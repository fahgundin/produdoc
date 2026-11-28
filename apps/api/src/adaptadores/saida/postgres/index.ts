import pg from 'pg';
import { migrar } from './migrar';
import {
  RepositorioDeFichasPostgres,
  RepositorioDeUsuariosPostgres,
  TrilhaDeAuditoriaPostgres,
} from './repositorios';

export {
  migrar,
  RepositorioDeFichasPostgres,
  RepositorioDeUsuariosPostgres,
  TrilhaDeAuditoriaPostgres,
};

/** Abre o pool, aplica as migrations pendentes e devolve os adaptadores prontos. */
export async function conectarPostgres(url: string) {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  const migracoesAplicadas = await migrar(pool);
  return {
    pool,
    migracoesAplicadas,
    repositorio: new RepositorioDeFichasPostgres(pool),
    usuarios: new RepositorioDeUsuariosPostgres(pool),
    trilha: new TrilhaDeAuditoriaPostgres(pool),
    fechar: () => pool.end(),
  };
}
