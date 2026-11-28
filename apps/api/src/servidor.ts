import { conectarPostgres } from './adaptadores/saida/postgres';
import { ConsultaDeEmbargosEmArquivo } from './adaptadores/saida/embargos-ibama/consulta-em-arquivo';
import { caminhoDaBaseDeEmbargos, montarApp, type Dependencias } from './composicao';
import { carregarDadosFicticios, carregarLoginsDeDemonstracao } from './dados-ficticios';

/** Com DATABASE_URL, persiste no PostgreSQL (migrations aplicadas ao subir); sem ela, em memória. */
const postgres = process.env.DATABASE_URL
  ? await conectarPostgres(process.env.DATABASE_URL)
  : undefined;
const persistencia: Partial<Dependencias> = postgres
  ? { repositorio: postgres.repositorio, usuarios: postgres.usuarios, trilha: postgres.trilha }
  : {};

// Base de embargos do Ibama: carregada na subida e recarregada quando o arquivo muda (carga periódica,
// nunca uma consulta externa por requisição).
const embargos = new ConsultaDeEmbargosEmArquivo(caminhoDaBaseDeEmbargos());
const { app, dependencias } = montarApp({ ...persistencia, consultaDeEmbargos: embargos });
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
if (!process.env.SESSAO_SEGREDO) {
  app.log.warn('SESSAO_SEGREDO não definido: segredo temporário, as sessões caem ao reiniciar.');
}

for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(sinal, () => void app.close().then(() => process.exit(0)));
}

await app.listen({ port: Number(process.env.PORTA ?? 3333), host: '0.0.0.0' });
