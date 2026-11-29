import {
  type AlterarImpedimentoEntradaDto,
  type MudarEstadoDoImpedimentoEntradaDto,
  type RegistrarImpedimentoEntradaDto,
  type AlterarAcaoEntradaDto,
  type CriarAcaoEntradaDto,
  type MudarEstadoDaAcaoEntradaDto,
  BoasVindasEnviadasSchema,
  ListaDeRequisitosSchema,
  RequisitoSchema,
  ListaDeModelosSchema,
  ModeloDeChecklistSchema,
  PrevisaoDeAplicabilidadeSchema,
  type RequisitoDto,
  type ModeloDeChecklistDto,
  type CriarRequisitoEntradaDto,
  type RevisarRequisitoEntradaDto,
  type CriarModeloEntradaDto,
  type RevisarModeloEntradaDto,
  type SituacaoDoRequisitoDto,
  type PreverAplicabilidadeEntradaDto,
  type PrevisaoDeAplicabilidadeDto,
  type AcrescentarItemEntradaDto,
  type MontarChecklistEntradaDto,
  ErroSchema,
  FichaAposAtualizarDocumentoSchema,
  EventoDaFichaSchema,
  FichaDetalheSchema,
  ListaDeFichasSchema,
  TIPO_DE_CONTEUDO_DA_EXPORTACAO,
  type FormatoDeExportacaoDto,
  ListaDeColegasSchema,
  ListaDeLeadsSchema,
  SessaoSchema,
  UsuarioSchema,
  type BoasVindasEnviadasDto,
  type FiltroDeFichasDto,
  type ColegaDto,
  type ListaDeLeadsDto,
  type CriarFichaEntradaDto,
  type FichaAposAtualizarDocumentoDto,
  type FichaDetalheDto,
  type FichaResumoDto,
  type SituacaoDeDocumentoDto,
  type UsuarioDto,
  type NomeDoCampoDto,
  type ValorCadastralDto,
} from '@produdoc/contratos';

/** Erro devolvido pela API, com o código estável do contrato. */
export class ErroDaApi extends Error {
  constructor(
    readonly codigo: string,
    mensagem: string,
    /** Só em ENTRADA_INVALIDA: cada campo recusado pela API, com o motivo. */
    readonly campos: readonly { campo: string; motivo: string }[] = [],
  ) {
    super(mensagem);
    this.name = 'ErroDaApi';
  }
}

export const sessaoExpirou = (e: unknown) =>
  e instanceof ErroDaApi && e.codigo === 'SESSAO_INVALIDA';

const TIPOS_DE_EVENTO_CONHECIDOS: ReadonlySet<string> = new Set(
  EventoDaFichaSchema.options.map((variante) => variante.shape.tipo.value),
);

/**
 * Evento de um tipo novo (a API pode ganhar variantes em versão minor do contrato) é ignorado,
 * em vez de derrubar a ficha inteira. Evento de tipo conhecido e malformado continua sendo erro.
 */
function lerFicha(corpo: unknown): FichaDetalheDto {
  if (typeof corpo === 'object' && corpo !== null && 'eventos' in corpo) {
    const { eventos } = corpo;
    if (Array.isArray(eventos)) {
      const conhecidos = (eventos as unknown[]).filter(
        (e) =>
          !(typeof e === 'object' && e !== null && 'tipo' in e && typeof e.tipo === 'string') ||
          TIPOS_DE_EVENTO_CONHECIDOS.has(e.tipo),
      );
      return FichaDetalheSchema.parse({ ...corpo, eventos: conhecidos });
    }
  }
  return FichaDetalheSchema.parse(corpo);
}

/**
 * Porta do painel para a API. Toda resposta é validada pelo contrato: se a API mudar
 * sem atualizar o contrato, o painel falha de forma explícita em vez de mostrar dado errado.
 */
export interface ClienteApiCatalogo {
  listarRequisitos(): Promise<RequisitoDto[]>;
  salvarRequisito(id: undefined, entrada: CriarRequisitoEntradaDto): Promise<RequisitoDto>;
  salvarRequisito(id: string, entrada: RevisarRequisitoEntradaDto): Promise<RequisitoDto>;
  situacaoDoRequisito(id: string, situacao: SituacaoDoRequisitoDto): Promise<RequisitoDto>;
  listarModelos(): Promise<ModeloDeChecklistDto[]>;
  salvarModelo(id: undefined, entrada: CriarModeloEntradaDto): Promise<ModeloDeChecklistDto>;
  salvarModelo(id: string, entrada: RevisarModeloEntradaDto): Promise<ModeloDeChecklistDto>;
  preverAplicabilidade(
    entrada: PreverAplicabilidadeEntradaDto,
  ): Promise<PrevisaoDeAplicabilidadeDto>;
  montar(fichaId: string, entrada: MontarChecklistEntradaDto): Promise<FichaDetalheDto>;
  acrescentar(fichaId: string, entrada: AcrescentarItemEntradaDto): Promise<FichaDetalheDto>;
  dispensar(fichaId: string, itemId: string, motivo: string): Promise<FichaDetalheDto>;
}

/** Arquivo exportado, pronto para salvar no computador. */
export interface ArquivoDaFicha {
  conteudo: Blob;
  nomeDoArquivo: string;
}

/** Ações de regularização das pendências (#57); todas devolvem a ficha atualizada. */
export interface ClienteApiAcoes {
  criar(fichaId: string, entrada: CriarAcaoEntradaDto): Promise<FichaDetalheDto>;
  alterar(
    fichaId: string,
    acaoId: string,
    mudancas: AlterarAcaoEntradaDto,
  ): Promise<FichaDetalheDto>;
  /** Muda o estado, conclui (com justificativa) ou reabre. */
  mudarEstado(
    fichaId: string,
    acaoId: string,
    entrada: MudarEstadoDaAcaoEntradaDto,
  ): Promise<FichaDetalheDto>;
}

/** Impedimentos além da documentação (#76); todos devolvem a ficha atualizada. */
export interface ClienteApiImpedimentos {
  registrar(fichaId: string, entrada: RegistrarImpedimentoEntradaDto): Promise<FichaDetalheDto>;
  alterar(
    fichaId: string,
    impedimentoId: string,
    mudancas: AlterarImpedimentoEntradaDto,
  ): Promise<FichaDetalheDto>;
  /** Muda o estado, resolve, descarta ou reabre, sempre dizendo de quem veio a informação. */
  mudarEstado(
    fichaId: string,
    impedimentoId: string,
    entrada: MudarEstadoDoImpedimentoEntradaDto,
  ): Promise<FichaDetalheDto>;
}

/** O que a fila do painel filtra hoje: a pendência do checklist. */
export type FiltroDaFila = Pick<FiltroDeFichasDto, 'pendencia' | 'situacaoDaPendencia'>;

export interface ClienteApi {
  catalogo: ClienteApiCatalogo;
  acoes: ClienteApiAcoes;
  impedimentos: ClienteApiImpedimentos;
  entrar(email: string, senha: string): Promise<UsuarioDto>;
  /** Usuário da sessão guardada, ou `null` se não houver sessão válida. */
  usuarioAtual(): Promise<UsuarioDto | null>;
  sair(): void;
  listarFichas(filtro?: FiltroDaFila): Promise<FichaResumoDto[]>;
  buscarFicha(id: string): Promise<FichaDetalheDto>;
  /** Cria uma ficha para uma família atendida pessoalmente (origem `painel`, na instituição de quem está logado). */
  criarFicha(entrada: CriarFichaEntradaDto): Promise<FichaDetalheDto>;
  /** Convida a família ao WhatsApp. A API recusa se `consentimentoConfirmado` não for `true`. */
  enviarBoasVindas(id: string, consentimentoConfirmado: boolean): Promise<BoasVindasEnviadasDto>;
  atualizarDocumento(
    id: string,
    /** Id do item no checklist da ficha. */
    itemId: string,
    situacao: SituacaoDeDocumentoDto,
    observacao?: string,
  ): Promise<FichaAposAtualizarDocumentoDto>;
  registrarDado(
    id: string,
    campo: NomeDoCampoDto,
    valor: ValorCadastralDto,
    versaoDosMembros?: string,
  ): Promise<FichaDetalheDto>;
  confirmarDado(id: string, campo: NomeDoCampoDto): Promise<FichaDetalheDto>;
  marcarParaPerguntar(id: string, campo: NomeDoCampoDto): Promise<FichaDetalheDto>;
  ouvirAudio(id: string, campo: NomeDoCampoDto): Promise<Blob>;
  /** Ficha em PDF ou CSV; dado cadastral ainda não conferido sai como pendente. */
  exportarFicha(id: string, formato: FormatoDeExportacaoDto): Promise<ArquivoDaFicha>;
  /** Responde ao agricultor pelo mesmo número do WhatsApp; devolve a ficha com a linha do tempo atualizada. */
  responderAoAgricultor(id: string, texto: string): Promise<FichaDetalheDto>;
  devolverAoBot(id: string): Promise<FichaDetalheDto>;
  /** Caixa de leads visível a quem está logado. */
  listarLeads(): Promise<ListaDeLeadsDto>;
  /** Assume o lead: quem está logado passa a responder e a ficha vai para conferência. */
  assumirLead(id: string): Promise<FichaDetalheDto>;
  /** Encerra o lead; o motivo é obrigatório. */
  descartarLead(id: string, motivo: string): Promise<FichaDetalheDto>;
  /** Define quem vai atender o lead (colega: só o administrador); ele continua na caixa. */
  atribuirLead(id: string, intermediarioId: string): Promise<FichaDetalheDto>;
  listarColegas(): Promise<ColegaDto[]>;
}

type Armazenamento = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const memoria = (): Armazenamento => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
};

const CHAVE = 'produdoc.sessao';

export function criarClienteHttp(
  opcoes: { base?: string; buscar?: typeof fetch; armazenamento?: Armazenamento } = {},
): ClienteApi {
  const { base = '/api', buscar = (...a) => fetch(...a), armazenamento = memoria() } = opcoes;

  const requisitar = async (caminho: string, init?: RequestInit) => {
    const token = armazenamento.getItem(CHAVE);
    const r = await buscar(`${base}${caminho}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!r.ok) {
      const erro = ErroSchema.parse(await r.json());
      if (erro.codigo === 'SESSAO_INVALIDA') armazenamento.removeItem(CHAVE);
      throw new ErroDaApi(erro.codigo, erro.mensagem, erro.campos);
    }
    return r;
  };
  const pedir = async (caminho: string, init?: RequestInit) =>
    (await requisitar(caminho, init)).json() as Promise<unknown>;
  const dado = (id: string, campo: NomeDoCampoDto) =>
    `/fichas/${encodeURIComponent(id)}/dados/${campo}`;

  const enviar = (caminho: string, method: 'POST' | 'PUT', corpo: unknown) =>
    pedir(caminho, { method, body: JSON.stringify(corpo) });
  const caminhoDoItem = (base: string, id: string) => `${base}/${encodeURIComponent(id)}`;
  const checklist = (id: string) => caminhoDoItem('/fichas', id) + '/checklist';
  const acoes = (id: string) => caminhoDoItem('/fichas', id) + '/acoes';
  const impedimentos = (id: string) => caminhoDoItem('/fichas', id) + '/impedimentos';

  return {
    impedimentos: {
      registrar: async (id, entrada) => lerFicha(await enviar(impedimentos(id), 'POST', entrada)),
      alterar: async (id, impedimentoId, mudancas) =>
        lerFicha(await enviar(caminhoDoItem(impedimentos(id), impedimentoId), 'PUT', mudancas)),
      mudarEstado: async (id, impedimentoId, entrada) =>
        lerFicha(
          await enviar(caminhoDoItem(impedimentos(id), impedimentoId) + '/estado', 'PUT', entrada),
        ),
    },
    acoes: {
      criar: async (id, entrada) => lerFicha(await enviar(acoes(id), 'POST', entrada)),
      alterar: async (id, acaoId, mudancas) =>
        lerFicha(await enviar(caminhoDoItem(acoes(id), acaoId), 'PUT', mudancas)),
      mudarEstado: async (id, acaoId, entrada) =>
        lerFicha(await enviar(caminhoDoItem(acoes(id), acaoId) + '/estado', 'PUT', entrada)),
    },
    catalogo: {
      listarRequisitos: async () => ListaDeRequisitosSchema.parse(await pedir('/requisitos')).itens,
      salvarRequisito: async (id, entrada) =>
        RequisitoSchema.parse(
          await enviar(
            id === undefined ? '/requisitos' : caminhoDoItem('/requisitos', id),
            id === undefined ? 'POST' : 'PUT',
            entrada,
          ),
        ),
      situacaoDoRequisito: async (id, situacao) =>
        RequisitoSchema.parse(
          await enviar(caminhoDoItem('/requisitos', id) + '/situacao', 'PUT', { situacao }),
        ),
      listarModelos: async () =>
        ListaDeModelosSchema.parse(await pedir('/modelos-de-checklist')).itens,
      salvarModelo: async (id, entrada) =>
        ModeloDeChecklistSchema.parse(
          await enviar(
            id === undefined ? '/modelos-de-checklist' : caminhoDoItem('/modelos-de-checklist', id),
            id === undefined ? 'POST' : 'PUT',
            entrada,
          ),
        ),
      preverAplicabilidade: async (entrada) =>
        PrevisaoDeAplicabilidadeSchema.parse(
          await enviar('/requisitos/previsao-de-aplicabilidade', 'POST', entrada),
        ),
      montar: async (id, entrada) =>
        lerFicha(await enviar(checklist(id) + '/montagem', 'POST', entrada)),
      acrescentar: async (id, entrada) =>
        lerFicha(await enviar(checklist(id) + '/itens', 'POST', entrada)),
      dispensar: async (id, itemId, motivo) =>
        lerFicha(
          await enviar(caminhoDoItem(checklist(id) + '/itens', itemId) + '/dispensa', 'PUT', {
            motivo,
          }),
        ),
    },
    entrar: async (email, senha) => {
      const sessao = SessaoSchema.parse(
        await pedir('/sessoes', { method: 'POST', body: JSON.stringify({ email, senha }) }),
      );
      armazenamento.setItem(CHAVE, sessao.token);
      return sessao.usuario;
    },
    usuarioAtual: async () => {
      if (!armazenamento.getItem(CHAVE)) return null;
      try {
        return UsuarioSchema.parse(await pedir('/sessoes/atual'));
      } catch (e) {
        if (sessaoExpirou(e)) return null;
        throw e;
      }
    },
    sair: () => armazenamento.removeItem(CHAVE),
    listarFichas: async (filtro = {}) => {
      const consulta = new URLSearchParams(
        Object.entries(filtro).filter((par): par is [string, string] => Boolean(par[1])),
      ).toString();
      return ListaDeFichasSchema.parse(await pedir(consulta ? `/fichas?${consulta}` : '/fichas'))
        .itens;
    },
    buscarFicha: async (id) => lerFicha(await pedir(`/fichas/${encodeURIComponent(id)}`)),
    criarFicha: async (entrada) =>
      lerFicha(await pedir('/fichas', { method: 'POST', body: JSON.stringify(entrada) })),
    enviarBoasVindas: async (id, consentimentoConfirmado) =>
      BoasVindasEnviadasSchema.parse(
        await pedir(`/fichas/${encodeURIComponent(id)}/boas-vindas`, {
          method: 'POST',
          body: JSON.stringify({ consentimentoConfirmado }),
        }),
      ),
    atualizarDocumento: async (id, itemId, situacao, observacao) => {
      const corpo = await pedir(
        `/fichas/${encodeURIComponent(id)}/documentos/${encodeURIComponent(itemId)}`,
        {
          method: 'PUT',
          body: JSON.stringify({ situacao, ...(observacao ? { observacao } : {}) }),
        },
      );
      const { avisoNaoEnviado } = FichaAposAtualizarDocumentoSchema.pick({
        avisoNaoEnviado: true,
      }).parse(corpo);
      return { ...lerFicha(corpo), ...(avisoNaoEnviado ? { avisoNaoEnviado } : {}) };
    },
    registrarDado: async (id, campo, valor, versaoDosMembros) =>
      lerFicha(
        await pedir(dado(id, campo), {
          method: 'PUT',
          body: JSON.stringify({ valor, versaoDosMembros }),
        }),
      ),
    confirmarDado: async (id, campo) =>
      lerFicha(await pedir(`${dado(id, campo)}/confirmacao`, { method: 'POST' })),
    marcarParaPerguntar: async (id, campo) =>
      lerFicha(await pedir(`${dado(id, campo)}/perguntar-novamente`, { method: 'POST' })),
    ouvirAudio: async (id, campo) => (await requisitar(`${dado(id, campo)}/audio`)).blob(),
    exportarFicha: async (id, formato) => {
      const r = await requisitar(`${caminhoDoItem('/fichas', id)}/exportacao?formato=${formato}`);
      // Como nas respostas JSON: o que sai do contrato vira erro, não um arquivo errado salvo.
      const tipo = (valor: string | null) => valor?.split(';')[0];
      if (tipo(r.headers.get('content-type')) !== tipo(TIPO_DE_CONTEUDO_DA_EXPORTACAO[formato])) {
        throw new Error('A API devolveu um arquivo fora do contrato.');
      }
      const nome = /filename="([^"]+)"/.exec(r.headers.get('content-disposition') ?? '')?.[1];
      return { conteudo: await r.blob(), nomeDoArquivo: nome ?? `ficha-cadastral.${formato}` };
    },
    devolverAoBot: async (id) =>
      lerFicha(await pedir(`/fichas/${encodeURIComponent(id)}/bot/retomar`, { method: 'POST' })),
    listarLeads: async () => ListaDeLeadsSchema.parse(await pedir('/leads')),
    assumirLead: async (id) =>
      lerFicha(await enviar(caminhoDoItem('/leads', id) + '/assumir', 'POST', {})),
    descartarLead: async (id, motivo) =>
      lerFicha(await enviar(caminhoDoItem('/leads', id) + '/descartar', 'POST', { motivo })),
    atribuirLead: async (id, intermediarioId) =>
      lerFicha(
        await enviar(caminhoDoItem('/leads', id) + '/atribuicao', 'POST', { intermediarioId }),
      ),
    listarColegas: async () => ListaDeColegasSchema.parse(await pedir('/colegas')).itens,
    responderAoAgricultor: async (id, texto) =>
      lerFicha(
        await pedir(`/fichas/${encodeURIComponent(id)}/mensagens`, {
          method: 'POST',
          body: JSON.stringify({ texto }),
        }),
      ),
  };
}
