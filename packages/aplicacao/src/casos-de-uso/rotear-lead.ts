import {
  decidirRoteamento,
  opcaoNaResposta,
  type Destino,
  type FichaFamilia,
  type Instituicao,
  type MotivoDaAtribuicao,
} from '@produdoc/dominio';
import type { RepositorioDeUsuarios } from '../portas/acesso';
import type { Mensageiro } from '../portas/mensageiro';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import type { RepositorioDeInstituicoes } from '../portas/repositorio-de-instituicoes';
import { textoDaEscolhaDeInstituicao, textoDoRoteamento } from './textos';

type MotivoAutomatico = Exclude<MotivoDaAtribuicao, 'reencaminhado'>;

export type ResultadoDoRoteamento =
  | { roteado: true; motivo: MotivoAutomatico; destino: Destino; avisoEnviado: boolean }
  | {
      roteado: false;
      motivo:
        | 'ficha-nao-encontrada'
        | 'fora-da-caixa-de-leads'
        | 'sem-consentimento'
        | 'ja-atribuido'
        | 'aguardando-escolha'
        | 'pergunta-enviada'
        | 'fila-geral'
        | 'ficha-mudou';
    };

const ROTULO_DO_MOTIVO: Record<MotivoAutomatico, string> = {
  convite: 'convite',
  citacao: 'instituição citada pelo agricultor',
  municipio: 'município de atuação',
};

/** Só o que o agricultor mandou com o aceite; marcas como "[CPF informado...]" não contam. */
const falasDoAgricultor = (ficha: FichaFamilia) =>
  ficha.eventos.flatMap((e) =>
    e.tipo === 'mensagem-recebida' && !e.texto.startsWith('[') ? [e.texto] : [],
  );

/** O município aparece no aviso só quando a instituição atende nele. */
export function municipioDoAviso(ficha: FichaFamilia, instituicao: Instituicao) {
  if (ficha.municipio && instituicao.atendeEm(ficha.municipio)) return ficha.municipio;
  return instituicao.municipios.length === 1 ? instituicao.municipios[0] : undefined;
}

/** Opção da pergunta: nome e, quando ajuda a distinguir, os municípios. */
const opcao = (i: Instituicao) =>
  i.municipios.length ? `${i.nome} (${i.municipios.slice(0, 3).join(', ')})` : i.nome;

const NUMERO = /^\s*([1-9])[\s.)]*$/;

/**
 * Roteia o lead para a instituição certa logo depois da validação (#26, #27).
 *
 * Quando roda: ficha do WhatsApp em `novo-lead`, com consentimento (#9), ainda sem instituição e sem
 * pergunta pendente. Roda de novo a cada mensagem enquanto o lead está na fila geral: o município ou a
 * citação podem chegar depois da validação.
 * O que faz: aplica `decidirRoteamento` (convite → citação → município → fila geral). Na atribuição,
 * o motivo vai para a linha do tempo e a família recebe o aviso de quem vai atendê-la; na menção
 * ambígua, recebe uma pergunta com as opções numeradas. Pessoa citada sem login ativo na instituição
 * não vira responsável: o lead vai só para a instituição.
 * Falha no envio do aviso não desfaz a atribuição.
 */
export class RotearLead {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly instituicoes: RepositorioDeInstituicoes,
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly mensageiro: Mensageiro,
    private readonly relogio: Relogio,
  ) {}

  async executar(fichaId: string): Promise<ResultadoDoRoteamento> {
    const ficha = await this.repositorio.buscarPorId(fichaId);
    const impedimento = this.impedimento(ficha);
    if (impedimento) return { roteado: false, motivo: impedimento };
    if (ficha!.escolhaDeInstituicao.length) return { roteado: false, motivo: 'aguardando-escolha' };

    const todas = await this.instituicoes.listar();
    // A lista pode demorar (banco): decide sobre a versão mais nova da ficha.
    const atual = await this.repositorio.buscarPorId(fichaId);
    if (!atual || this.impedimento(atual) || atual.escolhaDeInstituicao.length) {
      return { roteado: false, motivo: 'ficha-mudou' };
    }
    const decisao = decidirRoteamento(
      {
        ...(atual.convite ? { codigoDeConvite: atual.convite.codigo } : {}),
        falas: falasDoAgricultor(atual),
        municipio: atual.municipio,
      },
      todas,
    );
    if (decisao.tipo === 'fila-geral') return { roteado: false, motivo: 'fila-geral' };

    const porId = new Map(todas.map((i) => [i.id, i]));
    if (decisao.tipo === 'perguntar') {
      const opcoes = decisao.candidatos.map((c) => porId.get(c.instituicaoId)!);
      atual.perguntarInstituicao(
        opcoes.map((i) => i.id),
        this.relogio.agora(),
      );
      if (!(await this.repositorio.salvarLead(atual, undefined))) {
        return { roteado: false, motivo: 'ficha-mudou' };
      }
      await this.avisar(atual.id, textoDaEscolhaDeInstituicao(opcoes.map(opcao)));
      return { roteado: false, motivo: 'pergunta-enviada' };
    }

    const instituicao = porId.get(decisao.destino.instituicaoId)!;
    const destino = await this.destinoValido(decisao.destino);
    atual.rotear(
      destino,
      decisao.motivo,
      this.relogio.agora(),
      `Roteamento automático: ${ROTULO_DO_MOTIVO[decisao.motivo]} (${instituicao.nome})`,
    );
    if (!(await this.repositorio.salvarLead(atual, undefined))) {
      return { roteado: false, motivo: 'ficha-mudou' };
    }
    const avisoEnviado = await this.avisar(
      atual.id,
      textoDoRoteamento(instituicao.nome, municipioDoAviso(atual, instituicao)),
    );
    return { roteado: true, motivo: decisao.motivo, destino, avisoEnviado };
  }

  /**
   * A instituição que a resposta do agricultor escolheu (número da opção ou nome dela), ou
   * `undefined` se a resposta não escolheu nenhuma opção: aí a pergunta continua e a mensagem segue
   * o atendimento normal. Não grava nada.
   */
  async opcaoEscolhida(ficha: FichaFamilia, texto: string): Promise<Instituicao | undefined> {
    if (this.impedimento(ficha) || !ficha.escolhaDeInstituicao.length) return undefined;
    const opcoes = await Promise.all(
      ficha.escolhaDeInstituicao.map((id) => this.instituicoes.buscarPorId(id)),
    );
    const numero = NUMERO.exec(texto)?.[1];
    if (numero) return opcoes[Number(numero) - 1];
    return opcaoNaResposta(
      texto,
      opcoes.filter((i): i is Instituicao => !!i),
    );
  }

  /**
   * Atribui o lead à instituição escolhida pelo agricultor (motivo `citacao`). Devolve o aviso de quem
   * vai atendê-lo, que o atendimento manda junto com a resposta, ou `undefined` se o lead mudou.
   */
  async confirmarEscolha(fichaId: string, escolhida: Instituicao): Promise<string | undefined> {
    const ficha = await this.repositorio.buscarPorId(fichaId);
    if (!ficha || this.impedimento(ficha) || !ficha.escolhaDeInstituicao.includes(escolhida.id)) {
      return undefined;
    }
    ficha.rotear(
      { instituicaoId: escolhida.id },
      'citacao',
      this.relogio.agora(),
      `Roteamento automático: escolha do agricultor entre as instituições citadas (${escolhida.nome})`,
    );
    if (!(await this.repositorio.salvarLead(ficha, undefined))) return undefined;
    return textoDoRoteamento(escolhida.nome, municipioDoAviso(ficha, escolhida));
  }

  private impedimento(ficha: FichaFamilia | undefined) {
    if (!ficha) return 'ficha-nao-encontrada' as const;
    if (ficha.origem !== 'whatsapp' || ficha.etapa !== 'novo-lead') {
      return 'fora-da-caixa-de-leads' as const;
    }
    if (!ficha.consentiu) return 'sem-consentimento' as const;
    if (ficha.instituicaoId) return 'ja-atribuido' as const;
    return undefined;
  }

  /** A pessoa citada só vira responsável se o login dela está ativo na instituição de destino. */
  private async destinoValido(destino: Destino): Promise<Destino> {
    if (!destino.intermediarioId) return destino;
    const usuario = await this.usuarios.buscarPorId(destino.intermediarioId);
    return usuario?.ativo && usuario.instituicaoId === destino.instituicaoId
      ? destino
      : { instituicaoId: destino.instituicaoId };
  }

  private async avisar(fichaId: string, texto: string): Promise<boolean> {
    const ficha = await this.repositorio.buscarPorId(fichaId);
    if (!ficha) return false;
    try {
      await this.mensageiro.enviarTexto(ficha.telefone.valor, texto);
    } catch {
      return false;
    }
    // Relê antes de registrar: o webhook ou o painel podem ter gravado durante o envio.
    const atual = (await this.repositorio.buscarPorId(fichaId)) ?? ficha;
    atual.registrarMensagemAutomatica(texto, this.relogio.agora());
    await this.repositorio.salvar(atual);
    return true;
  }
}
