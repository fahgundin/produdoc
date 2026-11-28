import { conectarPostgres } from './adaptadores/saida/postgres';
import { ConsultaDeEmbargosEmArquivo } from './adaptadores/saida/embargos-ibama/consulta-em-arquivo';
import {
  PORTA_PADRAO_DO_DEBUG,
  caminhoDaBaseDeEmbargos,
  configDoDebug,
  montarApp,
  type Dependencias,
} from './composicao';
import { carregarDadosFicticios, carregarLoginsDeDemonstracao } from './dados-ficticios';

/** Com DATABASE_URL, persiste no PostgreSQL (migrations aplicadas ao subir); sem ela, em memória. */
const postgres = process.env.DATABASE_URL
  ? await conectarPostgres(process.env.DATABASE_URL)
  : undefined;
const persistencia: Partial<Dependencias> = postgres
  ? {
      repositorio: postgres.repositorio,
      usuarios: postgres.usuarios,
      trilha: postgres.trilha,
      diagnosticoDaPersistencia: {
        porta: 'persistência (fichas, usuários, trilha)',
        adaptador: 'PostgreSQL',
        tipo: 'real',
        verificar: async () => {
          await postgres.pool.query('select 1');
          return 'consulta respondeu';
        },
      },
    }
  : {};

const debug = configDoDebug(process.env);
// Base de embargos do Ibama: carregada na subida e recarregada quando o arquivo muda (carga periódica,
// nunca uma consulta externa por requisição).
const embargos = new ConsultaDeEmbargosEmArquivo(caminhoDaBaseDeEmbargos());
const { app, appDebug, dependencias } = montarApp({
  ...persistencia,
  debug,
  consultaDeEmbargos: embargos,
});
if (await embargos.recarregarSeMudou()) {
  app.log.info('Base de embargos do Ibama carregada.');
} else {
  app.log.warn(
    'Base de embargos do Ibama ausente: rode "pnpm --filter @produdoc/api embargos:atualizar".',
  );
}
const recarga = setInterval(
  () => void embargos.recarregarSeMudou(),
  Number(process.env.EMBARGOS_RECARGA_MINUTOS ?? 60) * 60_000,
);
recarga.unref();
if (postgres) {
  app.addHook('onClose', postgres.fechar);
  app.log.info({ migracoesAplicadas: postgres.migracoesAplicadas }, 'PostgreSQL conectado');
} else {
  app.log.warn('Sem DATABASE_URL: dados em memória, perdidos ao reiniciar.');
}

if (process.env.DADOS_FICTICIOS !== 'nao') {
  // Idempotente: salvar é upsert por id, então reiniciar não duplica.
  await carregarDadosFicticios(dependencias.repositorio);
  await carregarLoginsDeDemonstracao(dependencias.usuarios, dependencias.cifrador);
  app.log.warn(
    'Dados fictícios e logins de demonstração carregados (DADOS_FICTICIOS=nao desliga).',
  );
}
if (debug.habilitado) {
  app.log.warn(
    `PAINEL DE DEBUG LIGADO em 127.0.0.1:${debug.porta ?? PORTA_PADRAO_DO_DEBUG} (${debug.token ? 'com DEBUG_TOKEN' : 'só máquina local'}). Mensagens NÃO são enviadas de verdade.`,
  );
} else if (process.env.DEBUG_PAINEL === 'sim') {
  app.log.error(`DEBUG_PAINEL=sim ignorado: ${debug.motivo}`);
}
if (!process.env.SESSAO_SEGREDO) {
  app.log.warn('SESSAO_SEGREDO não definido: segredo temporário, as sessões caem ao reiniciar.');
}

for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(sinal, () => void app.close().then(() => process.exit(0)));
}

await app.listen({ port: Number(process.env.PORTA ?? 3333), host: '0.0.0.0' });
// O debug fica FORA da API principal: outra porta, só em loopback (nunca 0.0.0.0).
if (appDebug)
  await appDebug.listen({ port: debug.porta ?? PORTA_PADRAO_DO_DEBUG, host: '127.0.0.1' });
