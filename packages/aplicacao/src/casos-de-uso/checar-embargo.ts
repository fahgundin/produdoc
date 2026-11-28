import type { FichaFamilia, SituacaoDeDocumento } from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type {
  ConsentimentoDeConsulta,
  ConsultaDeEmbargos,
  PoliticaDeChecagemDeEmbargo,
  TermoDeEmbargo,
} from '../portas/consulta-de-embargos';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';

export interface EntradaChecarEmbargo {
  ator: Ator;
  fichaId: string;
}

export interface ResultadoDaChecagemDeEmbargo {
  ficha: FichaFamilia;
  /** `conferido` (sem embargo ativo) ou `irregular` (há termo ativo). */
  situacao: Extract<SituacaoDeDocumento, 'conferido' | 'irregular'>;
  /** Data da base do Ibama usada na checagem. */
  dataDaBase: string;
  termos: TermoDeEmbargo[];
}

const descreverTermo = (t: TermoDeEmbargo) => (t.data ? `${t.numero} (${t.data})` : t.numero);

/** Termos citados na observação do documento; o resto vira "e mais N" (a resposta da checagem traz todos). */
export const MAXIMO_DE_TERMOS_NA_OBSERVACAO = 5;

/** Os mais recentes primeiro (sem data por último), sem repetir número. */
function termosParaObservacao(termos: TermoDeEmbargo[]): string {
  const unicos = [...new Map(termos.map((t) => [t.numero, t])).values()].sort((a, b) =>
    (b.data ?? '').localeCompare(a.data ?? ''),
  );
  const citados = unicos.slice(0, MAXIMO_DE_TERMOS_NA_OBSERVACAO).map(descreverTermo).join(', ');
  const restantes = unicos.length - MAXIMO_DE_TERMOS_NA_OBSERVACAO;
  return restantes > 0 ? `${citados} e mais ${restantes}` : citados;
}

/**
 * Checa o embargo do Ibama de uma ficha pelo CPF e grava o resultado no documento `consulta-embargo`.
 *
 * Duas entradas para a mesma regra:
 * - `executar`: o intermediário aciona pelo painel. A base é a atuação dele sobre uma ficha que ele já
 *   pode ver (visibilidade e trilha de acesso de `AcessoAFichas`).
 * - `executarAutomatica`: sem operador (agendamento). Só roda com consentimento registrado (#9).
 *
 * Só roda se a política deixar (desligada até a #9; ligada só para demonstração, com ficha fictícia).
 * Só consulta ficha com CPF informado. Base indisponível nunca vira "sem embargo".
 */
export class ChecarEmbargoDaFicha {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly repositorio: RepositorioDeFichas,
    private readonly consulta: ConsultaDeEmbargos,
    private readonly consentimento: ConsentimentoDeConsulta,
    private readonly relogio: Relogio,
    private readonly politica: PoliticaDeChecagemDeEmbargo,
  ) {}

  async executar(entrada: EntradaChecarEmbargo): Promise<ResultadoDaChecagemDeEmbargo> {
    this.politica.exigirLigada();
    // Visibilidade primeiro (ficha de outra instituição segue 404), depois a política. A trilha só
    // recebe "alterou" quando o documento é de fato gravado: política recusada, base indisponível e CPF
    // ausente não alteram nada.
    const ficha = await this.acesso.visivel(entrada.ator, entrada.fichaId);
    this.politica.exigirPermitida(ficha);
    return this.checar(ficha, entrada.ator.usuarioId, () =>
      this.acesso.registrar(entrada.ator, entrada.fichaId, 'alterou'),
    );
  }

  async executarAutomatica(fichaId: string): Promise<ResultadoDaChecagemDeEmbargo> {
    this.politica.exigirLigada();
    const ficha = await this.repositorio.buscarPorId(fichaId);
    if (!ficha) throw new ErroDeAplicacao('FICHA_NAO_ENCONTRADA', 'Ficha não encontrada');
    if (!(await this.consentimento.registrado(fichaId))) {
      throw new ErroDeAplicacao(
        'CONSENTIMENTO_AUSENTE',
        'Sem consentimento registrado para consultar cadastros oficiais',
      );
    }
    this.politica.exigirPermitida(ficha);
    return this.checar(ficha, 'sistema');
  }

  private async checar(
    ficha: FichaFamilia,
    autor: string,
    aoGravar?: () => Promise<void>,
  ): Promise<ResultadoDaChecagemDeEmbargo> {
    if (!ficha.cpf) {
      throw new ErroDeAplicacao(
        'CPF_NAO_INFORMADO',
        'A ficha não tem CPF informado: não dá para checar embargo',
      );
    }
    const { dataDaBase, termos } = await this.consulta.consultarPorCpf(ficha.cpf.valor);
    const situacao = termos.length > 0 ? 'irregular' : 'conferido';
    const observacao =
      termos.length > 0
        ? `Embargo ativo no Ibama: ${termosParaObservacao(termos)}. Base do Ibama de ${dataDaBase}.`
        : `Sem embargo ativo na base do Ibama de ${dataDaBase}.`;
    ficha.atualizarDocumento('consulta-embargo', situacao, this.relogio.agora(), observacao, autor);
    await aoGravar?.();
    await this.acesso.salvar(ficha);
    return { ficha, situacao, dataDaBase, termos };
  }
}
