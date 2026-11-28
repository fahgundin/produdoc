import type {
  EntradaDoCampo,
  FichaFamilia,
  NomeDoCampo,
  OrigemDoDado,
  QuemConfirma,
} from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import type { Relogio } from '../portas/relogio';

export interface EntradaRegistrarDado<C extends NomeDoCampo = NomeDoCampo> {
  ator: Ator;
  fichaId: string;
  campo: C;
  valor: EntradaDoCampo[C];
}

/**
 * O intermediário informa ou corrige um dado cadastral pelo painel (origem `intermediario`).
 * A extração do áudio do agricultor (#11) terá um caso de uso próprio, sem ator do painel.
 */
export class RegistrarDadoCadastral {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar<C extends NomeDoCampo>(entrada: EntradaRegistrarDado<C>): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(entrada.ator, entrada.fichaId, 'alterou');
    const origem: OrigemDoDado = 'intermediario';
    ficha.registrarDado(
      entrada.campo,
      entrada.valor,
      origem,
      this.relogio.agora(),
      undefined,
      entrada.ator.usuarioId,
    );
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

export interface EntradaConfirmarDado {
  ator: Ator;
  fichaId: string;
  campo: NomeDoCampo;
}

/** O intermediário confere um dado que veio do agricultor. */
export class ConfirmarDadoCadastral {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaConfirmarDado): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(entrada.ator, entrada.fichaId, 'alterou');
    const por: QuemConfirma = 'intermediario';
    ficha.confirmarDado(entrada.campo, por, this.relogio.agora(), entrada.ator.usuarioId);
    await this.acesso.salvar(ficha);
    return ficha;
  }
}
