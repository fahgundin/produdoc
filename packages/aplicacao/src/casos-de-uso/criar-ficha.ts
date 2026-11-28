import { FichaFamilia, Telefone } from '@produdoc/dominio';
import type { Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { MontadorDeChecklist } from '../montador-de-checklist';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';

export interface EntradaCriarFicha {
  ator: Ator;
  nomeResponsavel: string;
  telefone: string;
  cpf?: string;
  municipio: string;
  uf: string;
}

/**
 * O intermediário cria a ficha de uma família que atendeu pessoalmente.
 * A ficha já nasce na instituição dele, com ele como responsável, e já com o checklist montado a
 * partir do modelo da UF. Um telefone = uma ficha.
 */
export class CriarFicha {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
    private readonly montador: MontadorDeChecklist,
  ) {}

  async executar({ ator, ...entrada }: EntradaCriarFicha): Promise<FichaFamilia> {
    const telefone = Telefone.criar(entrada.telefone).valor;
    if (await this.repositorio.buscarPorTelefone(telefone)) {
      throw new ErroDeAplicacao('TELEFONE_JA_CADASTRADO', 'Já existe ficha para este telefone');
    }
    const agora = this.relogio.agora();
    const ficha = FichaFamilia.criar({
      ...entrada,
      telefone,
      origem: 'painel',
      id: this.ids.novo(),
      agora,
    });
    ficha.atribuir(
      { instituicaoId: ator.instituicaoId, intermediarioId: ator.usuarioId },
      ator.usuarioId,
      agora,
    );
    await this.montador.aplicar(ficha, agora, ator.usuarioId);
    await this.repositorio.salvar(ficha);
    return ficha;
  }
}
