import type {
  CaixaDeEntrada,
  CaixaDeSaida,
  EntradaDaCaixa,
  EstadoDaEntrada,
  EstadoDaResposta,
  MensagemRecebida,
  NovaResposta,
  RespostaDaCaixa,
} from '@produdoc/aplicacao';
import type { Pool } from 'pg';

interface LinhaDeEntrada {
  chave: string;
  mensagem: MensagemRecebida | null;
  estado: EstadoDaEntrada;
  tentativas: number;
  proxima_tentativa_em: Date | null;
  erro: string | null;
  recebida_em: Date;
  atualizada_em: Date;
}

const paraEntrada = (l: LinhaDeEntrada): EntradaDaCaixa => ({
  chave: l.chave,
  ...(l.mensagem ? { mensagem: l.mensagem } : {}),
  estado: l.estado,
  tentativas: l.tentativas,
  proximaTentativaEm: l.proxima_tentativa_em,
  ...(l.erro ? { erro: l.erro } : {}),
  recebidaEm: l.recebida_em,
  atualizadaEm: l.atualizada_em,
});

/**
 * Cada transição é um único `update ... where estado = ...`: o banco decide quem leva a entrada, então
 * duas instâncias da API ou duas chamadas ao mesmo tempo não a processam juntas.
 */
export class CaixaDeEntradaPostgres implements CaixaDeEntrada {
  constructor(private readonly pool: Pool) {}

  async registrar(chave: string, mensagem: MensagemRecebida, agora: Date) {
    const r = await this.pool.query(
      `insert into entradas_do_whatsapp (chave, mensagem, estado, recebida_em, atualizada_em)
       values ($1, $2, 'recebida', $3, $3) on conflict (chave) do nothing`,
      [chave, JSON.stringify(mensagem), agora],
    );
    return r.rowCount === 1 ? ('nova' as const) : ('repetida' as const);
  }

  async reivindicar(chave: string, agora: Date) {
    const { rows } = await this.pool.query<LinhaDeEntrada>(
      `update entradas_do_whatsapp
          set estado = 'em-processamento', tentativas = tentativas + 1, atualizada_em = $2
        where chave = $1 and estado in ('recebida', 'falhou')
          and (proxima_tentativa_em is null or proxima_tentativa_em <= $2)
        returning *`,
      [chave, agora],
    );
    return rows[0] ? paraEntrada(rows[0]) : undefined;
  }

  async remetente(chave: string) {
    const { rows } = await this.pool.query<{ telefone: string | null }>(
      `select mensagem ->> 'telefone' as telefone from entradas_do_whatsapp where chave = $1`,
      [chave],
    );
    return rows[0]?.telefone ?? undefined;
  }

  async concluir(chave: string, agora: Date) {
    await this.pool.query(
      `update entradas_do_whatsapp
          set estado = 'concluida', mensagem = null, erro = null,
              proxima_tentativa_em = null, atualizada_em = $2
        where chave = $1`,
      [chave, agora],
    );
  }

  async falhar(chave: string, erro: string, proximaTentativaEm: Date | null, agora: Date) {
    await this.pool.query(
      `update entradas_do_whatsapp
          set estado = $2, erro = $3, proxima_tentativa_em = $4, atualizada_em = $5
        where chave = $1`,
      [chave, proximaTentativaEm ? 'falhou' : 'esgotada', erro, proximaTentativaEm, agora],
    );
  }

  async recuperarInterrompidas(limite: Date, maxTentativas: number, agora: Date) {
    const { rows } = await this.pool.query<{ chave: string }>(
      `update entradas_do_whatsapp
          set estado = case when tentativas >= $2 then 'esgotada' else 'recebida' end,
              erro = 'interrompida', atualizada_em = $3
        where estado = 'em-processamento' and atualizada_em <= $1
        returning chave`,
      [limite, maxTentativas, agora],
    );
    return rows.map((r) => r.chave);
  }

  async pendentes(agora: Date, limite: number) {
    const { rows } = await this.pool.query<{ chave: string }>(
      `select chave from entradas_do_whatsapp
        where estado in ('recebida', 'falhou')
          and (proxima_tentativa_em is null or proxima_tentativa_em <= $1)
        order by recebida_em, chave limit $2`,
      [agora, limite],
    );
    return rows.map((r) => r.chave);
  }

  async esgotadas() {
    const { rows } = await this.pool.query<LinhaDeEntrada>(
      `select * from entradas_do_whatsapp where estado = 'esgotada' order by recebida_em, chave`,
    );
    return rows.map(paraEntrada);
  }

  async reabrir(chave: string, agora: Date) {
    const r = await this.pool.query(
      `update entradas_do_whatsapp
          set estado = 'recebida', tentativas = 0, proxima_tentativa_em = null, atualizada_em = $2
        where chave = $1 and estado = 'esgotada' and mensagem is not null`,
      [chave, agora],
    );
    return r.rowCount === 1;
  }
}

interface LinhaDeResposta {
  chave: string;
  ficha_id: string;
  telefone: string;
  texto: string;
  estado: EstadoDaResposta;
  tentativas: number;
  proxima_tentativa_em: Date | null;
  erro: string | null;
  criada_em: Date;
  atualizada_em: Date;
}

const paraResposta = (l: LinhaDeResposta): RespostaDaCaixa => ({
  chave: l.chave,
  fichaId: l.ficha_id,
  telefone: l.telefone,
  texto: l.texto,
  estado: l.estado,
  tentativas: l.tentativas,
  proximaTentativaEm: l.proxima_tentativa_em,
  ...(l.erro ? { erro: l.erro } : {}),
  criadaEm: l.criada_em,
  atualizadaEm: l.atualizada_em,
});

export class CaixaDeSaidaPostgres implements CaixaDeSaida {
  constructor(private readonly pool: Pool) {}

  async agendar(r: NovaResposta, agora: Date) {
    const res = await this.pool.query(
      `insert into respostas_do_whatsapp
         (chave, ficha_id, telefone, texto, estado, criada_em, atualizada_em)
       values ($1, $2, $3, $4, 'pendente', $5, $5) on conflict (chave) do nothing`,
      [r.chave, r.fichaId, r.telefone, r.texto, agora],
    );
    return res.rowCount === 1 ? ('nova' as const) : ('repetida' as const);
  }

  async buscar(chave: string) {
    const { rows } = await this.pool.query<LinhaDeResposta>(
      'select * from respostas_do_whatsapp where chave = $1',
      [chave],
    );
    return rows[0] ? paraResposta(rows[0]) : undefined;
  }

  async reivindicar(chave: string, agora: Date) {
    const { rows } = await this.pool.query<LinhaDeResposta>(
      `update respostas_do_whatsapp
          set estado = 'enviando', tentativas = tentativas + 1, atualizada_em = $2
        where chave = $1 and estado = 'pendente'
          and (proxima_tentativa_em is null or proxima_tentativa_em <= $2)
        returning *`,
      [chave, agora],
    );
    return rows[0] ? paraResposta(rows[0]) : undefined;
  }

  async confirmar(chave: string, agora: Date) {
    await this.pool.query(
      `update respostas_do_whatsapp
          set estado = 'enviada', texto = '', erro = null,
              proxima_tentativa_em = null, atualizada_em = $2
        where chave = $1`,
      [chave, agora],
    );
  }

  async falhar(chave: string, erro: string, proximaTentativaEm: Date | null, agora: Date) {
    await this.pool.query(
      `update respostas_do_whatsapp
          set estado = $2, erro = $3, proxima_tentativa_em = $4, atualizada_em = $5
        where chave = $1`,
      [chave, proximaTentativaEm ? 'pendente' : 'esgotada', erro, proximaTentativaEm, agora],
    );
  }

  async recuperarInterrompidas(limite: Date, maxTentativas: number, agora: Date) {
    const { rows } = await this.pool.query<{ chave: string }>(
      `update respostas_do_whatsapp
          set estado = case when tentativas >= $2 then 'esgotada' else 'pendente' end,
              erro = 'interrompida', atualizada_em = $3
        where estado = 'enviando' and atualizada_em <= $1
        returning chave`,
      [limite, maxTentativas, agora],
    );
    return rows.map((r) => r.chave);
  }

  async pendentes(agora: Date, limite: number) {
    const { rows } = await this.pool.query<{ chave: string }>(
      `select chave from respostas_do_whatsapp
        where estado = 'pendente' and (proxima_tentativa_em is null or proxima_tentativa_em <= $1)
        order by criada_em, chave limit $2`,
      [agora, limite],
    );
    return rows.map((r) => r.chave);
  }

  async esgotadas() {
    const { rows } = await this.pool.query<LinhaDeResposta>(
      `select * from respostas_do_whatsapp where estado = 'esgotada' order by criada_em, chave`,
    );
    return rows.map(paraResposta);
  }

  async reabrir(chave: string, agora: Date) {
    const r = await this.pool.query(
      `update respostas_do_whatsapp
          set estado = 'pendente', tentativas = 0, proxima_tentativa_em = null, atualizada_em = $2
        where chave = $1 and estado = 'esgotada'`,
      [chave, agora],
    );
    return r.rowCount === 1;
  }
}
