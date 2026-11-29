import type { Etapa, FichaFamilia } from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { RepositorioDeUsuarios } from '../portas/acesso';
import type { Relogio } from '../portas/relogio';

/**
 * Lead que já tem responsável só muda pelas mãos dele ou do administrador da instituição. Vale para
 * toda ação sobre a ficha enquanto ela está em `novo-lead`.
 */
export const exigirDonoDoLeadOuAdmin = (ator: Ator) => (ficha: FichaFamilia) => {
  const dono = ficha.etapa === 'novo-lead' ? ficha.intermediarioId : undefined;
  if (dono && dono !== ator.usuarioId && ator.papel !== 'administrador-da-instituicao') {
    throw new ErroDeAplicacao('ACESSO_NEGADO', 'Este lead está com outra pessoa da instituição');
  }
};

/** Intermediário só atribui a si; o administrador, a qualquer colega ativo da mesma instituição. */
export async function exigirDestinoPermitido(
  usuarios: RepositorioDeUsuarios,
  ator: Ator,
  intermediarioId: string,
  recusa = 'Só o administrador distribui fichas para colegas',
): Promise<void> {
  if (intermediarioId === ator.usuarioId) return;
  if (ator.papel !== 'administrador-da-instituicao') {
    throw new ErroDeAplicacao('ACESSO_NEGADO', recusa);
  }
  const colega = await usuarios.buscarPorId(intermediarioId);
  if (!colega?.ativo || colega.instituicaoId !== ator.instituicaoId) {
    throw new ErroDeAplicacao('INTERMEDIARIO_INVALIDO', 'Intermediário não é da sua instituição');
  }
}

export interface EntradaMudarEtapa {
  ator: Ator;
  fichaId: string;
  etapa: Etapa;
  observacao?: string;
}

/** O intermediário move a ficha no acompanhamento do cadastro. O autor é o usuário da sessão. */
export class MudarEtapa {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaMudarEtapa): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(
      entrada.ator,
      entrada.fichaId,
      'alterou',
      exigirDonoDoLeadOuAdmin(entrada.ator),
    );
    ficha.mudarEtapa(
      entrada.etapa,
      entrada.ator.usuarioId,
      this.relogio.agora(),
      entrada.observacao,
    );
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

export interface EntradaAtribuirFicha {
  ator: Ator;
  fichaId: string;
  /** Sem valor: o próprio ator assume a ficha. */
  intermediarioId?: string;
  observacao?: string;
}

/**
 * Atribui a ficha à instituição do ator.
 * - Intermediário: só assume para si.
 * - Administrador da instituição: distribui para qualquer colega ativo da mesma instituição.
 * Passar ficha para outra instituição fica com o roteamento (#27).
 */
export class AtribuirFicha {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaAtribuirFicha): Promise<FichaFamilia> {
    const { ator } = entrada;
    const intermediarioId = entrada.intermediarioId ?? ator.usuarioId;
    await exigirDestinoPermitido(this.usuarios, ator, intermediarioId);
    const ficha = await this.acesso.abrir(
      ator,
      entrada.fichaId,
      'alterou',
      exigirDonoDoLeadOuAdmin(ator),
    );
    ficha.atribuir(
      { instituicaoId: ator.instituicaoId, intermediarioId },
      ator.usuarioId,
      this.relogio.agora(),
      entrada.observacao,
    );
    await this.acesso.salvar(ficha);
    return ficha;
  }
}
