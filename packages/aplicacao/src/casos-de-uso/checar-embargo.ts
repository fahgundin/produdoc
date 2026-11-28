import type { FichaFamilia, SituacaoDeDocumento } from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type {
  ConsentimentoDeConsulta,
  ConsultaDeEmbargos,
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

/**
 * Checa o embargo do Ibama de uma ficha pelo CPF e grava o resultado no documento `consulta-embargo`.
 *
 * Duas entradas para a mesma regra:
 * - `executar`: o intermediário aciona pelo painel. A base é a atuação dele sobre uma ficha que ele já
 *   pode ver (visibilidade e trilha de acesso de `AcessoAFichas`).
 * - `executarAutomatica`: sem operador (agendamento). Só roda com consentimento registrado (#9).
 *
 * Só consulta ficha com CPF informado. Base indisponível nunca vira "sem embargo".
 */
export class ChecarEmbargoDaFicha {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly repositorio: RepositorioDeFichas,
    private readonly consulta: ConsultaDeEmbargos,
    private readonly consentimento: ConsentimentoDeConsulta,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaChecarEmbargo): Promise<ResultadoDaChecagemDeEmbargo> {
    const ficha = await this.acesso.abrir(entrada.ator, entrada.fichaId, 'alterou');
    return this.checar(ficha);
  }

  async executarAutomatica(fichaId: string): Promise<ResultadoDaChecagemDeEmbargo> {
    const ficha = await this.repositorio.buscarPorId(fichaId);
    if (!ficha) throw new ErroDeAplicacao('FICHA_NAO_ENCONTRADA', 'Ficha não encontrada');
    if (!(await this.consentimento.registrado(fichaId))) {
      throw new ErroDeAplicacao(
        'CONSENTIMENTO_AUSENTE',
        'Sem consentimento registrado para consultar cadastros oficiais',
      );
    }
    return this.checar(ficha);
  }

  private async checar(ficha: FichaFamilia): Promise<ResultadoDaChecagemDeEmbargo> {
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
        ? `Embargo ativo no Ibama: ${termos.map(descreverTermo).join(', ')}. Base do Ibama de ${dataDaBase}.`
        : `Sem embargo ativo na base do Ibama de ${dataDaBase}.`;
    ficha.atualizarDocumento('consulta-embargo', situacao, this.relogio.agora(), observacao);
    await this.acesso.salvar(ficha);
    return { ficha, situacao, dataDaBase, termos };
  }
}
