import {
  CaixaDeEntradaEmMemoria,
  CaixaDeSaidaEmMemoria,
  RepositorioDeFichasEmMemoria,
  RepositorioDeInstituicoesEmMemoria,
  RepositorioDeRequisitosEmMemoria,
  RepositorioDeUnidadesEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from '@produdoc/aplicacao/testes';
import { contratoDasCaixas } from './contratos-das-caixas';
import { contratoDaPersistencia } from './contratos-das-portas';

contratoDaPersistencia('em memória', async () => ({
  fichas: new RepositorioDeFichasEmMemoria(),
  catalogo: new RepositorioDeRequisitosEmMemoria(),
  instituicoes: new RepositorioDeInstituicoesEmMemoria(),
  unidades: new RepositorioDeUnidadesEmMemoria(),
  usuarios: new RepositorioDeUsuariosEmMemoria(),
  trilha: new TrilhaDeAuditoriaEmMemoria(),
}));

contratoDasCaixas('em memória', async () => ({
  entrada: new CaixaDeEntradaEmMemoria(),
  saida: new CaixaDeSaidaEmMemoria(),
}));
