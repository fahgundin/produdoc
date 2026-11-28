import {
  ErroSchema,
  FichaDetalheSchema,
  ListaDeFichasSchema,
  type FichaDetalheDto,
  type FichaResumoDto,
  type SituacaoDeDocumentoDto,
  type TipoDeDocumentoDto,
} from '@produdoc/contratos';

/**
 * Porta do painel para a API. Toda resposta é validada pelo contrato: se a API mudar
 * sem atualizar o contrato, o painel falha de forma explícita em vez de mostrar dado errado.
 */
export interface ClienteApi {
  listarFichas(): Promise<FichaResumoDto[]>;
  buscarFicha(id: string): Promise<FichaDetalheDto>;
  atualizarDocumento(
    id: string,
    tipo: TipoDeDocumentoDto,
    situacao: SituacaoDeDocumentoDto,
    observacao?: string,
  ): Promise<FichaDetalheDto>;
}

export function criarClienteHttp(base = '/api', buscar: typeof fetch = fetch): ClienteApi {
  const pedir = async (caminho: string, init?: RequestInit) => {
    const r = await buscar(`${base}${caminho}`, {
      ...init,
      headers: { 'content-type': 'application/json' },
    });
    const corpo: unknown = await r.json();
    if (!r.ok) throw new Error(ErroSchema.parse(corpo).mensagem);
    return corpo;
  };
  return {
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
  };
}
