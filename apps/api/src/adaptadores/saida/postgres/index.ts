import pg from 'pg';
import { CaixaDeEntradaPostgres, CaixaDeSaidaPostgres } from './caixas';
import { migrar } from './migrar';
import {
  RepositorioDeFichasPostgres,
  RepositorioDeInstituicoesPostgres,
  RepositorioDeRequisitosPostgres,
  RepositorioDeUnidadesPostgres,
  RepositorioDeUsuariosPostgres,
  TrilhaDeAuditoriaPostgres,
} from './repositorios';

export {
  CaixaDeEntradaPostgres,
  CaixaDeSaidaPostgres,
  migrar,
  RepositorioDeFichasPostgres,
  RepositorioDeInstituicoesPostgres,
  RepositorioDeRequisitosPostgres,
  RepositorioDeUnidadesPostgres,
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
    requisitos: new RepositorioDeRequisitosPostgres(pool),
    instituicoes: new RepositorioDeInstituicoesPostgres(pool),
    unidades: new RepositorioDeUnidadesPostgres(pool),
    usuarios: new RepositorioDeUsuariosPostgres(pool),
    trilha: new TrilhaDeAuditoriaPostgres(pool),
    caixaDeEntrada: new CaixaDeEntradaPostgres(pool),
    caixaDeSaida: new CaixaDeSaidaPostgres(pool),
    fechar: () => pool.end(),
  };
}
