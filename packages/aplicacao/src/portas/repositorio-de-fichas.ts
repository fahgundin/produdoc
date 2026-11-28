import type { FichaFamilia } from '@produdoc/dominio';

export interface FiltroDeFichas {
  uf?: string;
  municipio?: string;
}

/** Porta de saída: persistência das fichas. Implementações vivem em apps/api/src/adaptadores/saida. */
export interface RepositorioDeFichas {
  salvar(ficha: FichaFamilia): Promise<void>;
  buscarPorId(id: string): Promise<FichaFamilia | undefined>;
  buscarPorTelefone(telefone: string): Promise<FichaFamilia | undefined>;
  listar(filtro?: FiltroDeFichas): Promise<FichaFamilia[]>;
}
