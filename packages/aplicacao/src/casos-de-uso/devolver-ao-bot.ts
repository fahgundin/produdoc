import type { FichaFamilia } from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import type { Relogio } from '../portas/relogio';

/** O técnico encerra o atendimento: o bot volta a responder à família (#124). */
export class DevolverAoBot {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(ator: Ator, fichaId: string): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(ator, fichaId, 'alterou');
    ficha.devolverAoBot(this.relogio.agora());
    await this.acesso.salvar(ficha);
    return ficha;
  }
}
