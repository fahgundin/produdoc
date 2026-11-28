import {
  ModeloDeChecklist,
  Requisito,
  type DadosDoModelo,
  type DadosDoRequisito,
  type RevisaoDoModelo,
  type RevisaoDoRequisito,
  type SituacaoDoRequisito,
} from '@produdoc/dominio';
import type { Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Relogio } from '../portas/relogio';
import type {
  FiltroDeModelos,
  FiltroDeRequisitos,
  RepositorioDeRequisitos,
} from '../portas/repositorio-de-requisitos';

/**
 * O catálogo é global: mudar um requisito ou um modelo vale para os checklists NOVOS de todas as
 * instituições. Por isso só o administrador da instituição cadastra e revisa; qualquer intermediário lê.
 */
function exigirAdministrador(ator: Ator): void {
  if (ator.papel !== 'administrador-da-instituicao') {
    throw new ErroDeAplicacao('ACESSO_NEGADO', 'Só o administrador cadastra requisitos e modelos');
  }
}

const requisitoOuErro = async (repo: RepositorioDeRequisitos, id: string): Promise<Requisito> =>
  (await repo.buscarPorId(id)) ??
  Promise.reject(new ErroDeAplicacao('REQUISITO_NAO_ENCONTRADO', 'Requisito não encontrado'));

const modeloOuErro = async (
  repo: RepositorioDeRequisitos,
  id: string,
): Promise<ModeloDeChecklist> =>
  (await repo.buscarModeloPorId(id)) ??
  Promise.reject(
    new ErroDeAplicacao('MODELO_NAO_ENCONTRADO', 'Modelo de checklist não encontrado'),
  );

/** Todo requisito citado por um modelo precisa existir no catálogo. */
async function conferirRequisitos(repo: RepositorioDeRequisitos, ids: readonly string[]) {
  const existentes = new Set((await repo.buscarPorIds(ids)).map((r) => r.id));
  const faltando = ids.filter((id) => !existentes.has(id));
  if (faltando.length > 0) {
    throw new ErroDeAplicacao(
      'REQUISITO_NAO_ENCONTRADO',
      `Requisito não encontrado no catálogo: ${faltando.join(', ')}`,
    );
  }
}

export interface EntradaCadastrarRequisito extends DadosDoRequisito {
  ator: Ator;
}

export class CadastrarRequisito {
  constructor(
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, ...dados }: EntradaCadastrarRequisito): Promise<Requisito> {
    exigirAdministrador(ator);
    const requisito = Requisito.criar({
      ...dados,
      id: this.ids.novo(),
      revisadoPor: ator.usuarioId,
      agora: this.relogio.agora(),
    });
    await this.catalogo.salvar(requisito);
    return requisito;
  }
}

export interface EntradaRevisarRequisito {
  ator: Ator;
  id: string;
  mudancas: RevisaoDoRequisito;
}

/** Revisão de conteúdo: registra a data de revisão e quem revisou. */
export class RevisarRequisito {
  constructor(
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, id, mudancas }: EntradaRevisarRequisito): Promise<Requisito> {
    exigirAdministrador(ator);
    const requisito = await requisitoOuErro(this.catalogo, id);
    requisito.revisar(mudancas, ator.usuarioId, this.relogio.agora());
    await this.catalogo.salvar(requisito);
    return requisito;
  }
}

export interface EntradaAlterarSituacao {
  ator: Ator;
  id: string;
  situacao: SituacaoDoRequisito;
}

/** Inativar tira o requisito dos checklists novos; as fichas que já o têm não mudam. */
export class AlterarSituacaoDoRequisito {
  constructor(
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, id, situacao }: EntradaAlterarSituacao): Promise<Requisito> {
    exigirAdministrador(ator);
    const requisito = await requisitoOuErro(this.catalogo, id);
    requisito.alterarSituacao(situacao, ator.usuarioId, this.relogio.agora());
    await this.catalogo.salvar(requisito);
    return requisito;
  }
}

export class ListarRequisitos {
  constructor(private readonly catalogo: RepositorioDeRequisitos) {}
  executar(filtro?: FiltroDeRequisitos): Promise<Requisito[]> {
    return this.catalogo.listar(filtro);
  }
}

export class ConsultarRequisito {
  constructor(private readonly catalogo: RepositorioDeRequisitos) {}
  executar(id: string): Promise<Requisito> {
    return requisitoOuErro(this.catalogo, id);
  }
}

export interface EntradaCadastrarModelo extends DadosDoModelo {
  ator: Ator;
}

export class CadastrarModelo {
  constructor(
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, ...dados }: EntradaCadastrarModelo): Promise<ModeloDeChecklist> {
    exigirAdministrador(ator);
    const modelo = ModeloDeChecklist.criar({
      ...dados,
      id: this.ids.novo(),
      revisadoPor: ator.usuarioId,
      agora: this.relogio.agora(),
    });
    await conferirRequisitos(this.catalogo, modelo.dados.requisitoIds);
    await this.catalogo.salvarModelo(modelo);
    return modelo;
  }
}

export interface EntradaRevisarModelo {
  ator: Ator;
  id: string;
  mudancas: RevisaoDoModelo;
}

export class RevisarModelo {
  constructor(
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, id, mudancas }: EntradaRevisarModelo): Promise<ModeloDeChecklist> {
    exigirAdministrador(ator);
    const modelo = await modeloOuErro(this.catalogo, id);
    modelo.revisar(mudancas, ator.usuarioId, this.relogio.agora());
    await conferirRequisitos(this.catalogo, modelo.dados.requisitoIds);
    await this.catalogo.salvarModelo(modelo);
    return modelo;
  }
}

export class AlterarSituacaoDoModelo {
  constructor(
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, id, situacao }: EntradaAlterarSituacao): Promise<ModeloDeChecklist> {
    exigirAdministrador(ator);
    const modelo = await modeloOuErro(this.catalogo, id);
    modelo.alterarSituacao(situacao, ator.usuarioId, this.relogio.agora());
    await this.catalogo.salvarModelo(modelo);
    return modelo;
  }
}

export class ListarModelos {
  constructor(private readonly catalogo: RepositorioDeRequisitos) {}
  executar(filtro?: FiltroDeModelos): Promise<ModeloDeChecklist[]> {
    return this.catalogo.listarModelos(filtro);
  }
}

export class ConsultarModelo {
  constructor(private readonly catalogo: RepositorioDeRequisitos) {}
  executar(id: string): Promise<ModeloDeChecklist> {
    return modeloOuErro(this.catalogo, id);
  }
}
