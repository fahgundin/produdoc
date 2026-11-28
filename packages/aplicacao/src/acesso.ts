import type { Etapa, FichaFamilia, Papel } from '@produdoc/dominio';
import { ErroDeAplicacao } from './erros';
import type { AcaoAuditada, TrilhaDeAuditoria } from './portas/acesso';
import type { Relogio } from './portas/relogio';
import type { RepositorioDeFichas } from './portas/repositorio-de-fichas';

/** Quem está usando a plataforma, já autenticado. Todo caso de uso do painel recebe um. */
export interface Ator {
  usuarioId: string;
  instituicaoId: string;
  papel: Papel;
}

/** Antes da validação a ficha ainda não é lead: nenhum intermediário a vê (#26). */
const ETAPAS_ANTES_DO_LEAD: readonly Etapa[] = ['em-coleta', 'em-validacao'];

/**
 * Regra de visibilidade:
 * - ficha de uma instituição → só quem é dessa instituição;
 * - ficha sem instituição (fila geral) → qualquer intermediário, mas só depois de virar lead.
 */
export function podeVerFicha(ator: Ator, ficha: FichaFamilia): boolean {
  if (ficha.instituicaoId) return ficha.instituicaoId === ator.instituicaoId;
  return !ETAPAS_ANTES_DO_LEAD.includes(ficha.etapa);
}

/**
 * Abre uma ficha para um ator: confere a visibilidade e registra o acesso na trilha.
 * Ficha invisível responde como inexistente, para não revelar que ela existe.
 */
export class AcessoAFichas {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly trilha: TrilhaDeAuditoria,
    private readonly relogio: Relogio,
  ) {}

  async abrir(ator: Ator, fichaId: string, acao: AcaoAuditada): Promise<FichaFamilia> {
    const ficha = await this.repositorio.buscarPorId(fichaId);
    if (!ficha || !podeVerFicha(ator, ficha)) {
      throw new ErroDeAplicacao('FICHA_NAO_ENCONTRADA', 'Ficha não encontrada');
    }
    await this.trilha.registrar({
      fichaId,
      usuarioId: ator.usuarioId,
      acao,
      em: this.relogio.agora(),
    });
    return ficha;
  }

  /**
   * Relê a ficha sem nova entrada na trilha (o acesso já foi registrado em `abrir`).
   * Usado depois de uma chamada de rede demorada, para aplicar o evento sobre a versão mais recente
   * em vez de sobrescrever o que outra pessoa gravou nesse meio-tempo. Não é bloqueio otimista (#15).
   */
  async recarregar(fichaId: string): Promise<FichaFamilia> {
    const ficha = await this.repositorio.buscarPorId(fichaId);
    if (!ficha) throw new ErroDeAplicacao('FICHA_NAO_ENCONTRADA', 'Ficha não encontrada');
    return ficha;
  }

  async salvar(ficha: FichaFamilia): Promise<void> {
    await this.repositorio.salvar(ficha);
  }
}
