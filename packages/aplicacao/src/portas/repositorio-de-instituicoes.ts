import type { Instituicao } from '@produdoc/dominio';

/**
 * Porta de saída: o cadastro das instituições que recebem leads (#27).
 * Garante: `salvar` cria ou substitui pelo id; as buscas devolvem cópias (sem referência compartilhada
 * com o que foi salvo); `listar` ordena por id; `buscarPorCodigo` acha pelo código de convite exato.
 * Implementações vivem em apps/api/src/adaptadores/saida.
 */
export interface RepositorioDeInstituicoes {
  salvar(instituicao: Instituicao): Promise<void>;
  buscarPorId(id: string): Promise<Instituicao | undefined>;
  buscarPorCodigo(codigoDeConvite: string): Promise<Instituicao | undefined>;
  listar(): Promise<Instituicao[]>;
}
