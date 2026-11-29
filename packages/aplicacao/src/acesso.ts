import type { FichaFamilia, Papel } from '@produdoc/dominio';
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

/**
 * Regra de visibilidade:
 * - ficha de uma instituição → só quem é dessa instituição;
 * - ficha sem instituição (fila geral) → qualquer intermediário, depois de virar lead ou, antes disso,
 *   se a família pediu uma pessoa (#114): o bot prometeu que alguém a atenderia. Também aparece quem
 *   consentiu e contou a história (#125), para o técnico não esperar a leitura nem a validação.
 */
export function podeVerFicha(ator: Ator, ficha: FichaFamilia): boolean {
  if (ficha.instituicaoId) return ficha.instituicaoId === ator.instituicaoId;
  return ficha.pediuUmaPessoa || ficha.contouHistoria || !ficha.antesDeSerLead;
}

/**
 * Abre uma ficha para um ator: confere a visibilidade e registra o acesso na trilha.
 * Ficha invisível responde como inexistente, para não revelar que ela existe.
 * `guarda` (opcional) roda depois da visibilidade e ANTES de registrar na trilha: se lançar, nada é
 * registrado (ex.: política que recusa a ação sem que ela tenha acontecido).
 */
export class AcessoAFichas {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly trilha: TrilhaDeAuditoria,
    private readonly relogio: Relogio,
  ) {}

  async abrir(
    ator: Ator,
    fichaId: string,
    acao: AcaoAuditada,
    guarda?: (ficha: FichaFamilia) => void | Promise<void>,
  ): Promise<FichaFamilia> {
    const ficha = await this.visivel(ator, fichaId);
    await guarda?.(ficha);
    await this.registrar(ator, fichaId, acao);
    return ficha;
  }

  /** Busca a ficha conferindo só a visibilidade (404 se invisível), sem registrar na trilha. */
  async visivel(ator: Ator, fichaId: string): Promise<FichaFamilia> {
    const ficha = await this.repositorio.buscarPorId(fichaId);
    if (!ficha || !podeVerFicha(ator, ficha)) {
      throw new ErroDeAplicacao('FICHA_NAO_ENCONTRADA', 'Ficha não encontrada');
    }
    return ficha;
  }

  /** Registra um acesso na trilha (para quem já usou `visivel` e só registra quando a ação acontece). */
  async registrar(ator: Ator, fichaId: string, acao: AcaoAuditada): Promise<void> {
    await this.trilha.registrar({
      fichaId,
      usuarioId: ator.usuarioId,
      acao,
      em: this.relogio.agora(),
    });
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

  /** Ver `RepositorioDeFichas.salvarLead`: `false` se outra ação chegou antes. */
  async salvarLead(
    ficha: FichaFamilia,
    intermediarioAnterior: string | undefined,
  ): Promise<boolean> {
    return this.repositorio.salvarLead(ficha, intermediarioAnterior);
  }
}
