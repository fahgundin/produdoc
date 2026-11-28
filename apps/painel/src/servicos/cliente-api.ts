import {
  ErroSchema,
  FichaDetalheSchema,
  ListaDeFichasSchema,
  SessaoSchema,
  UsuarioSchema,
  type FichaDetalheDto,
  type FichaResumoDto,
  type SituacaoDeDocumentoDto,
  type TipoDeDocumentoDto,
  type UsuarioDto,
} from '@produdoc/contratos';

/** Erro devolvido pela API, com o código estável do contrato. */
export class ErroDaApi extends Error {
  constructor(
    readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroDaApi';
  }
}

export const sessaoExpirou = (e: unknown) =>
  e instanceof ErroDaApi && e.codigo === 'SESSAO_INVALIDA';

/**
 * Porta do painel para a API. Toda resposta é validada pelo contrato: se a API mudar
 * sem atualizar o contrato, o painel falha de forma explícita em vez de mostrar dado errado.
 */
export interface ClienteApi {
  entrar(email: string, senha: string): Promise<UsuarioDto>;
  /** Usuário da sessão guardada, ou `null` se não houver sessão válida. */
  usuarioAtual(): Promise<UsuarioDto | null>;
  sair(): void;
  listarFichas(): Promise<FichaResumoDto[]>;
  buscarFicha(id: string): Promise<FichaDetalheDto>;
  atualizarDocumento(
    id: string,
    tipo: TipoDeDocumentoDto,
    situacao: SituacaoDeDocumentoDto,
    observacao?: string,
  ): Promise<FichaDetalheDto>;
  /** Responde ao agricultor pelo mesmo número do WhatsApp; devolve a ficha com a linha do tempo atualizada. */
  responderAoAgricultor(id: string, texto: string): Promise<FichaDetalheDto>;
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

  const pedir = async (caminho: string, init?: RequestInit) => {
    const token = armazenamento.getItem(CHAVE);
    const r = await buscar(`${base}${caminho}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    });
    const corpo: unknown = await r.json();
    if (!r.ok) {
      const erro = ErroSchema.parse(corpo);
      if (erro.codigo === 'SESSAO_INVALIDA') armazenamento.removeItem(CHAVE);
      throw new ErroDaApi(erro.codigo, erro.mensagem);
    }
    return corpo;
  };

  return {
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
    listarFichas: async () => ListaDeFichasSchema.parse(await pedir('/fichas')).itens,
    buscarFicha: async (id) =>
      FichaDetalheSchema.parse(await pedir(`/fichas/${encodeURIComponent(id)}`)),
    atualizarDocumento: async (id, tipo, situacao, observacao) =>
      FichaDetalheSchema.parse(
        await pedir(`/fichas/${encodeURIComponent(id)}/documentos/${tipo}`, {
          method: 'PUT',
          body: JSON.stringify({ situacao, ...(observacao ? { observacao } : {}) }),
        }),
      ),
    responderAoAgricultor: async (id, texto) =>
      FichaDetalheSchema.parse(
        await pedir(`/fichas/${encodeURIComponent(id)}/mensagens`, {
          method: 'POST',
          body: JSON.stringify({ texto }),
        }),
      ),
  };
}
