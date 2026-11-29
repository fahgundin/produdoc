import type { DadosDaUnidade } from '@produdoc/dominio';

/** O que a busca encontrou: dados de uma unidade com o serviço descrito pela própria fonte. */
export type UnidadeEncontrada = Omit<DadosDaUnidade, 'servicos'> & { servico: string };

export interface PedidoDeBuscaDeUnidades {
  requisitoId: string;
  /** O serviço a procurar, em palavras (ex.: "Emissão do CAF"). */
  servico: string;
  /** Município de MT (nome oficial) em torno do qual procurar. */
  municipio: string;
}

/**
 * Porta de saída: busca de unidades de atendimento em fonte externa (#55), quando o catálogo revisado
 * não cobre a região. Opcional: sem provedor adotado, `provedor` é `undefined` e ninguém chama `buscar`.
 * Garante: devolve no máximo poucas unidades por pedido (o adaptador documenta o limite e o provedor),
 * cada uma com o link da fonte; falha (rede, cota, resposta inválida) é lançada como erro, sem
 * resultado parcial. O que volta é só candidato: vira unidade "a verificar" e nunca indicação direta.
 */
export interface BuscaDeUnidades {
  readonly provedor: string | undefined;
  buscar(pedido: PedidoDeBuscaDeUnidades): Promise<UnidadeEncontrada[]>;
}

/** Nenhum provedor adotado (padrão do MVP). */
export const SEM_BUSCA_DE_UNIDADES: BuscaDeUnidades = {
  provedor: undefined,
  buscar: async () => [],
};
