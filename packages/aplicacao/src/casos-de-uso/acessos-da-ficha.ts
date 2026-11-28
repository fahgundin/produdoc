import type { Ator } from '../acesso';
import type { AcessoAFichas } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { RegistroDeAcesso, TrilhaDeAuditoria } from '../portas/acesso';

/** Administrador da instituição consulta quem acessou uma ficha (LGPD). */
export class ListarAcessosDaFicha {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly trilha: TrilhaDeAuditoria,
  ) {}

  async executar(ator: Ator, fichaId: string): Promise<RegistroDeAcesso[]> {
    if (ator.papel !== 'administrador-da-instituicao') {
      throw new ErroDeAplicacao('ACESSO_NEGADO', 'Só o administrador da instituição vê os acessos');
    }
    await this.acesso.abrir(ator, fichaId, 'visualizou');
    return this.trilha.daFicha(fichaId);
  }
}
