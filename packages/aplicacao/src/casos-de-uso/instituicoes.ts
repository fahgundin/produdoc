import {
  codigoDeConviteDe,
  ErroDeDominio,
  Instituicao,
  type DadosDaInstituicao,
  type FichaFamilia,
} from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { RepositorioDeUsuarios } from '../portas/acesso';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Mensageiro } from '../portas/mensageiro';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeInstituicoes } from '../portas/repositorio-de-instituicoes';
import { exigirDonoDoLeadOuAdmin } from './acompanhamento';
import { municipioDoAviso } from './rotear-lead';
import { textoDoRoteamento } from './textos';

/** Tentativas de achar um código de convite livre antes de desistir. */
const TENTATIVAS_DE_CODIGO = 5;

/** Texto que o QR do convite põe no WhatsApp do agricultor, já com o código. */
export const mensagemDeConvite = (codigo: string) =>
  `Olá! Quero fazer meu cadastro. Código de convite: ${codigo}`;

/**
 * O administrador cadastra (ou altera) a própria instituição para receber leads (#27). Só a dele:
 * nenhuma instituição mexe no cadastro de outra. O código de convite nasce no primeiro cadastro e não
 * muda depois. Pessoa com `usuarioId` precisa ser um colega ativo da mesma instituição.
 */
export class CadastrarInstituicao {
  constructor(
    private readonly instituicoes: RepositorioDeInstituicoes,
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
  ) {}

  async executar(ator: Ator, dados: DadosDaInstituicao): Promise<Instituicao> {
    if (ator.papel !== 'administrador-da-instituicao') {
      throw new ErroDeAplicacao('ACESSO_NEGADO', 'Só o administrador cadastra a instituição');
    }
    for (const pessoa of dados.intermediarios) {
      if (!pessoa.usuarioId?.trim()) continue;
      const usuario = await this.usuarios.buscarPorId(pessoa.usuarioId.trim());
      if (!usuario?.ativo || usuario.instituicaoId !== ator.instituicaoId) {
        throw new ErroDeAplicacao(
          'INTERMEDIARIO_INVALIDO',
          'Intermediário não é da sua instituição',
        );
      }
    }
    const agora = this.relogio.agora();
    const existente = await this.instituicoes.buscarPorId(ator.instituicaoId);
    if (existente) {
      existente.alterar(dados, agora);
      await this.instituicoes.salvar(existente);
      return existente;
    }
    const nova = Instituicao.criar(ator.instituicaoId, dados, await this.codigoLivre(), agora);
    await this.instituicoes.salvar(nova);
    return nova;
  }

  private async codigoLivre(): Promise<string> {
    for (let i = 0; i < TENTATIVAS_DE_CODIGO; i += 1) {
      const codigo = codigoDeConviteDe(this.ids.novo());
      if (!(await this.instituicoes.buscarPorCodigo(codigo))) return codigo;
    }
    throw new ErroDeDominio('CODIGO_INDISPONIVEL', 'Não foi possível gerar o código de convite');
  }
}

/** O cadastro da instituição de quem está logado, com o código de convite. */
export class ConsultarMinhaInstituicao {
  constructor(private readonly instituicoes: RepositorioDeInstituicoes) {}

  async executar(ator: Ator): Promise<Instituicao> {
    const instituicao = await this.instituicoes.buscarPorId(ator.instituicaoId);
    if (!instituicao) {
      throw new ErroDeAplicacao(
        'INSTITUICAO_NAO_CADASTRADA',
        'Sua instituição ainda não tem cadastro para receber leads',
      );
    }
    return instituicao;
  }
}

/** Todas as instituições cadastradas: para escolher para onde reencaminhar um lead. */
export class ListarInstituicoes {
  constructor(private readonly instituicoes: RepositorioDeInstituicoes) {}

  executar(): Promise<Instituicao[]> {
    return this.instituicoes.listar();
  }
}

export interface EntradaReencaminharLead {
  ator: Ator;
  fichaId: string;
  instituicaoId: string;
  observacao?: string;
}

export interface ResultadoDoReencaminhamento {
  ficha: FichaFamilia;
  avisoNaoEnviado: boolean;
}

/**
 * O intermediário refaz a atribuição do lead (#27): passa a outra instituição cadastrada o lead que
 * chegou para a dele. Vale só em `novo-lead` e só para o dono do lead ou o administrador. O motivo vai
 * para a linha do tempo e a família é avisada de quem vai atendê-la; a ficha some da instituição que
 * a passou adiante. Lead da fila geral não se reencaminha: quem quiser atendê-lo o assume.
 */
export class ReencaminharLead {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly instituicoes: RepositorioDeInstituicoes,
    private readonly mensageiro: Mensageiro,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaReencaminharLead): Promise<ResultadoDoReencaminhamento> {
    const { ator } = entrada;
    const destino = await this.instituicoes.buscarPorId(entrada.instituicaoId);
    if (!destino) {
      throw new ErroDeAplicacao(
        'INSTITUICAO_NAO_CADASTRADA',
        'Instituição de destino não cadastrada',
      );
    }
    const ficha = await this.acesso.visivel(ator, entrada.fichaId);
    ficha.exigirLead();
    if (ficha.instituicaoId !== ator.instituicaoId) {
      throw new ErroDeAplicacao(
        'ACESSO_NEGADO',
        'Só a instituição que recebeu o lead o reencaminha',
      );
    }
    exigirDonoDoLeadOuAdmin(ator)(ficha);
    const dono = ficha.intermediarioId;
    ficha.reencaminharLead(destino.id, ator.usuarioId, this.relogio.agora(), entrada.observacao);
    if (!(await this.acesso.salvarLead(ficha, dono))) {
      throw new ErroDeDominio('LEAD_INDISPONIVEL', 'Outra pessoa acabou de mexer neste lead');
    }
    await this.acesso.registrar(ator, ficha.id, 'alterou');

    const aviso = textoDoRoteamento(destino.nome, municipioDoAviso(ficha, destino));
    try {
      await this.mensageiro.enviarTexto(ficha.telefone.valor, aviso);
    } catch {
      return { ficha, avisoNaoEnviado: true };
    }
    const atual = await this.acesso.recarregar(ficha.id);
    atual.registrarMensagemAutomatica(aviso, this.relogio.agora());
    await this.acesso.salvar(atual);
    return { ficha: atual, avisoNaoEnviado: false };
  }
}
