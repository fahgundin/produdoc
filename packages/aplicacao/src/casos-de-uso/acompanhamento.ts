import type { Autor, Etapa, FichaFamilia } from '@produdoc/dominio';
import { ErroDeAplicacao } from '../erros';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';

const buscar = async (repositorio: RepositorioDeFichas, id: string) => {
  const ficha = await repositorio.buscarPorId(id);
  if (!ficha) throw new ErroDeAplicacao('FICHA_NAO_ENCONTRADA', 'Ficha não encontrada');
  return ficha;
};

export interface EntradaMudarEtapa {
  fichaId: string;
  etapa: Etapa;
  autor: Autor;
  observacao?: string;
}

/** Move a ficha no acompanhamento do cadastro (pelo intermediário ou por automação). */
export class MudarEtapa {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaMudarEtapa): Promise<FichaFamilia> {
    const ficha = await buscar(this.repositorio, entrada.fichaId);
    ficha.mudarEtapa(entrada.etapa, entrada.autor, this.relogio.agora(), entrada.observacao);
    await this.repositorio.salvar(ficha);
    return ficha;
  }
}

export interface EntradaAtribuirFicha {
  fichaId: string;
  instituicaoId: string;
  intermediarioId?: string;
  autor: Autor;
  observacao?: string;
}

/** Atribui a ficha a uma instituição (e, se houver, a um intermediário). Base do roteamento (#27). */
export class AtribuirFicha {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaAtribuirFicha): Promise<FichaFamilia> {
    const ficha = await buscar(this.repositorio, entrada.fichaId);
    ficha.atribuir(
      {
        instituicaoId: entrada.instituicaoId,
        ...(entrada.intermediarioId ? { intermediarioId: entrada.intermediarioId } : {}),
      },
      entrada.autor,
      this.relogio.agora(),
      entrada.observacao,
    );
    await this.repositorio.salvar(ficha);
    return ficha;
  }
}
