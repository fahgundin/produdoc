import type { CaixaDeEntrada, EntradaDaCaixa } from '../portas/caixa-de-entrada';
import type { CaixaDeSaida, NovaResposta, RespostaDaCaixa } from '../portas/caixa-de-saida';
import type { MensagemRecebida } from '../casos-de-uso/atender-mensagem-whatsapp';

const venceu = (proxima: Date | null, agora: Date) =>
  proxima === null || proxima.getTime() <= agora.getTime();

/** Caixa de entrada em memória: padrão sem banco e dublê dos testes. Atômica porque o Node é single-thread. */
export class CaixaDeEntradaEmMemoria implements CaixaDeEntrada {
  private readonly itens = new Map<string, EntradaDaCaixa>();

  async registrar(chave: string, mensagem: MensagemRecebida, agora: Date) {
    if (this.itens.has(chave)) return 'repetida' as const;
    this.itens.set(chave, {
      chave,
      mensagem,
      estado: 'recebida',
      tentativas: 0,
      proximaTentativaEm: null,
      recebidaEm: agora,
      atualizadaEm: agora,
    });
    return 'nova' as const;
  }

  async reivindicar(chave: string, agora: Date) {
    const e = this.itens.get(chave);
    if (!e || !(e.estado === 'recebida' || e.estado === 'falhou')) return undefined;
    if (!venceu(e.proximaTentativaEm, agora)) return undefined;
    e.estado = 'em-processamento';
    e.tentativas += 1;
    e.atualizadaEm = agora;
    return { ...e };
  }

  async remetente(chave: string) {
    return this.itens.get(chave)?.mensagem?.telefone;
  }

  async concluir(chave: string, agora: Date) {
    const e = this.itens.get(chave);
    if (!e) return;
    delete e.mensagem;
    delete e.erro;
    e.estado = 'concluida';
    e.proximaTentativaEm = null;
    e.atualizadaEm = agora;
  }

  async falhar(chave: string, erro: string, proximaTentativaEm: Date | null, agora: Date) {
    const e = this.itens.get(chave);
    if (!e) return;
    e.estado = proximaTentativaEm ? 'falhou' : 'esgotada';
    e.erro = erro;
    e.proximaTentativaEm = proximaTentativaEm;
    e.atualizadaEm = agora;
  }

  async recuperarInterrompidas(limite: Date, maxTentativas: number, agora: Date) {
    const tocadas: string[] = [];
    for (const e of this.itens.values()) {
      if (e.estado !== 'em-processamento' || e.atualizadaEm.getTime() > limite.getTime()) continue;
      e.estado = e.tentativas >= maxTentativas ? 'esgotada' : 'recebida';
      e.erro = 'interrompida';
      e.atualizadaEm = agora;
      tocadas.push(e.chave);
    }
    return tocadas;
  }

  async pendentes(agora: Date, limite: number) {
    return [...this.itens.values()]
      .filter(
        (e) =>
          (e.estado === 'recebida' || e.estado === 'falhou') && venceu(e.proximaTentativaEm, agora),
      )
      .sort((a, b) => a.recebidaEm.getTime() - b.recebidaEm.getTime())
      .slice(0, limite)
      .map((e) => e.chave);
  }

  async esgotadas() {
    return [...this.itens.values()].filter((e) => e.estado === 'esgotada').map((e) => ({ ...e }));
  }

  async reabrir(chave: string, agora: Date) {
    const e = this.itens.get(chave);
    if (!e || e.estado !== 'esgotada' || !e.mensagem) return false;
    e.estado = 'recebida';
    e.tentativas = 0;
    e.proximaTentativaEm = null;
    e.atualizadaEm = agora;
    return true;
  }

  /** Só para teste: o estado de uma entrada. */
  ver(chave: string): EntradaDaCaixa | undefined {
    const e = this.itens.get(chave);
    return e ? { ...e } : undefined;
  }
}

export class CaixaDeSaidaEmMemoria implements CaixaDeSaida {
  private readonly itens = new Map<string, RespostaDaCaixa>();

  async agendar(resposta: NovaResposta, agora: Date) {
    if (this.itens.has(resposta.chave)) return 'repetida' as const;
    this.itens.set(resposta.chave, {
      ...resposta,
      estado: 'pendente',
      tentativas: 0,
      proximaTentativaEm: null,
      criadaEm: agora,
      atualizadaEm: agora,
    });
    return 'nova' as const;
  }

  async buscar(chave: string) {
    const r = this.itens.get(chave);
    return r ? { ...r } : undefined;
  }

  async reivindicar(chave: string, agora: Date) {
    const r = this.itens.get(chave);
    if (!r || r.estado !== 'pendente' || !venceu(r.proximaTentativaEm, agora)) return undefined;
    r.estado = 'enviando';
    r.tentativas += 1;
    r.atualizadaEm = agora;
    return { ...r };
  }

  async confirmar(chave: string, agora: Date) {
    const r = this.itens.get(chave);
    if (!r) return;
    r.estado = 'enviada';
    r.texto = '';
    delete r.erro;
    r.proximaTentativaEm = null;
    r.atualizadaEm = agora;
  }

  async falhar(chave: string, erro: string, proximaTentativaEm: Date | null, agora: Date) {
    const r = this.itens.get(chave);
    if (!r) return;
    r.estado = proximaTentativaEm ? 'pendente' : 'esgotada';
    r.erro = erro;
    r.proximaTentativaEm = proximaTentativaEm;
    r.atualizadaEm = agora;
  }

  async recuperarInterrompidas(limite: Date, maxTentativas: number, agora: Date) {
    const tocadas: string[] = [];
    for (const r of this.itens.values()) {
      if (r.estado !== 'enviando' || r.atualizadaEm.getTime() > limite.getTime()) continue;
      r.estado = r.tentativas >= maxTentativas ? 'esgotada' : 'pendente';
      r.erro = 'interrompida';
      r.atualizadaEm = agora;
      tocadas.push(r.chave);
    }
    return tocadas;
  }

  async pendentes(agora: Date, limite: number) {
    return [...this.itens.values()]
      .filter((r) => r.estado === 'pendente' && venceu(r.proximaTentativaEm, agora))
      .sort((a, b) => a.criadaEm.getTime() - b.criadaEm.getTime())
      .slice(0, limite)
      .map((r) => r.chave);
  }

  async esgotadas() {
    return [...this.itens.values()].filter((r) => r.estado === 'esgotada').map((r) => ({ ...r }));
  }

  async reabrir(chave: string, agora: Date) {
    const r = this.itens.get(chave);
    if (!r || r.estado !== 'esgotada') return false;
    r.estado = 'pendente';
    r.tentativas = 0;
    r.proximaTentativaEm = null;
    r.atualizadaEm = agora;
    return true;
  }
}
