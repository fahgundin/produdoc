import {
  RepositorioDeFichasEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from '@produdoc/aplicacao/testes';
import { contratoDaPersistencia } from './contratos-das-portas';

contratoDaPersistencia('em memória', async () => ({
  fichas: new RepositorioDeFichasEmMemoria(),
  usuarios: new RepositorioDeUsuariosEmMemoria(),
  trilha: new TrilhaDeAuditoriaEmMemoria(),
}));
