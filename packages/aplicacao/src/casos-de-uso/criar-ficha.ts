import { FichaFamilia, type OrigemDaFicha, Telefone } from '@produdoc/dominio';
import { ErroDeAplicacao } from '../erros';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';

export interface EntradaCriarFicha {
  nomeResponsavel: string;
  telefone: string;
  cpf?: string;
  municipio: string;
  uf: string;
  origem: OrigemDaFicha;
}

/** Cria a ficha da família. Um telefone = uma ficha. */
export class CriarFicha {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaCriarFicha): Promise<FichaFamilia> {
    const telefone = Telefone.criar(entrada.telefone).valor;
    if (await this.repositorio.buscarPorTelefone(telefone)) {
      throw new ErroDeAplicacao('TELEFONE_JA_CADASTRADO', 'Já existe ficha para este telefone');
    }
    const ficha = FichaFamilia.criar({
      ...entrada,
      telefone,
      id: this.ids.novo(),
      agora: this.relogio.agora(),
    });
    await this.repositorio.salvar(ficha);
    return ficha;
  }
}
