import type { Etapa, FichaFamilia } from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { RepositorioDeUsuarios } from '../portas/acesso';
import type { Relogio } from '../portas/relogio';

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
    const ficha = await this.acesso.abrir(entrada.ator, entrada.fichaId, 'alterou');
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
    if (intermediarioId !== ator.usuarioId) {
      if (ator.papel !== 'administrador-da-instituicao') {
        throw new ErroDeAplicacao(
          'ACESSO_NEGADO',
          'Só o administrador distribui fichas para colegas',
        );
      }
      const colega = await this.usuarios.buscarPorId(intermediarioId);
      if (!colega?.ativo || colega.instituicaoId !== ator.instituicaoId) {
        throw new ErroDeAplicacao(
          'INTERMEDIARIO_INVALIDO',
          'Intermediário não é da sua instituição',
        );
      }
    }
    const ficha = await this.acesso.abrir(ator, entrada.fichaId, 'alterou');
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
