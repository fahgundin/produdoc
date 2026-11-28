import type {
  EntradaDoCampo,
  FichaFamilia,
  NomeDoCampo,
  OrigemDoDado,
  QuemConfirma,
} from '@produdoc/dominio';
import { ErroDeAplicacao } from '../erros';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';

export interface EntradaRegistrarDado<C extends NomeDoCampo = NomeDoCampo> {
  fichaId: string;
  campo: C;
  valor: EntradaDoCampo[C];
  origem: OrigemDoDado;
}

const buscar = async (repositorio: RepositorioDeFichas, id: string) => {
  const ficha = await repositorio.buscarPorId(id);
  if (!ficha) throw new ErroDeAplicacao('FICHA_NAO_ENCONTRADA', 'Ficha não encontrada');
  return ficha;
};

/**
 * Registra um dado cadastral na ficha. Usado pelo painel (origem `intermediario`) e,
 * nas próximas issues, pela extração do áudio do agricultor (origem `audio`).
 */
export class RegistrarDadoCadastral {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar<C extends NomeDoCampo>(entrada: EntradaRegistrarDado<C>): Promise<FichaFamilia> {
    const ficha = await buscar(this.repositorio, entrada.fichaId);
    ficha.registrarDado(entrada.campo, entrada.valor, entrada.origem, this.relogio.agora());
    await this.repositorio.salvar(ficha);
    return ficha;
  }
}

export interface EntradaConfirmarDado {
  fichaId: string;
  campo: NomeDoCampo;
  por: QuemConfirma;
}

export class ConfirmarDadoCadastral {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaConfirmarDado): Promise<FichaFamilia> {
    const ficha = await buscar(this.repositorio, entrada.fichaId);
    ficha.confirmarDado(entrada.campo, entrada.por, this.relogio.agora());
    await this.repositorio.salvar(ficha);
    return ficha;
  }
}
