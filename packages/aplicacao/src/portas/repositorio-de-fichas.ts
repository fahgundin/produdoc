import type { Etapa, FichaFamilia } from '@produdoc/dominio';

export interface FiltroDeFichas {
  uf?: string;
  municipio?: string;
  etapa?: Etapa;
  instituicaoId?: string;
}

/** Porta de saída: persistência das fichas. Implementações vivem em apps/api/src/adaptadores/saida. */
export interface RepositorioDeFichas {
  salvar(ficha: FichaFamilia): Promise<void>;
  /**
   * Grava a ficha só se a que está guardada continua em `novo-lead` e com o mesmo intermediário lido
   * (`intermediarioAnterior`). Conferir e gravar são uma operação só: de duas ações simultâneas sobre
   * o mesmo lead, uma recebe `false` e nada grava.
   */
  salvarLead(ficha: FichaFamilia, intermediarioAnterior: string | undefined): Promise<boolean>;
  buscarPorId(id: string): Promise<FichaFamilia | undefined>;
  /** Acha o mesmo celular com ou sem o nono dígito. */
  buscarPorTelefone(telefone: string): Promise<FichaFamilia | undefined>;
  listar(filtro?: FiltroDeFichas): Promise<FichaFamilia[]>;
}
