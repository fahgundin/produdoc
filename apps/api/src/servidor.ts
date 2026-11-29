import { ApagarRelatosRetidosVencidos } from '@produdoc/aplicacao';
import { apagarAudiosVencidos, diasDeRetencao } from './adaptadores/saida/retencao-de-audios';

import { CarregarCatalogoInicial } from '@produdoc/aplicacao';
import { conectarPostgres } from './adaptadores/saida/postgres';
import { ConsultaDeEmbargosEmArquivo } from './adaptadores/saida/embargos-ibama/consulta-em-arquivo';
import {
  PORTA_PADRAO_DO_DEBUG,
  caminhoDaBaseDeEmbargos,
  configDoDebug,
  configDosEmbargos,
  montarApp,
  type Dependencias,
} from './composicao';
import { resumoDoErro } from './privacidade';
import { carregarDadosFicticios, carregarLoginsDeDemonstracao } from './dados-ficticios';

/** Com DATABASE_URL, persiste no PostgreSQL (migrations aplicadas ao subir); sem ela, em memória. */
const postgres = process.env.DATABASE_URL
  ? await conectarPostgres(process.env.DATABASE_URL)
  : undefined;
const persistencia: Partial<Dependencias> = postgres
  ? {
      repositorio: postgres.repositorio,
      requisitos: postgres.requisitos,
      instituicoes: postgres.instituicoes,
      unidades: postgres.unidades,
      usuarios: postgres.usuarios,
      trilha: postgres.trilha,
      caixaDeEntrada: postgres.caixaDeEntrada,
      caixaDeSaida: postgres.caixaDeSaida,
      diagnosticoDaPersistencia: {
        porta: 'persistência (fichas, catálogo, instituições, unidades, usuários, trilha)',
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
const configEmbargos = configDosEmbargos(process.env);
const embargos = new ConsultaDeEmbargosEmArquivo(caminhoDaBaseDeEmbargos(), {
  idadeMaximaDias: configEmbargos.idadeMaximaDias,
});
const { app, appDebug, dependencias, varrerCaixas } = montarApp({
  ...persistencia,
  debug,
  consultaDeEmbargos: embargos,
  embargos: configEmbargos, // os avisos de valor inválido são logados por montarApp
});
app.log.info(
  configEmbargos.checagemLigada
    ? 'Checagem de embargo LIGADA (EMBARGOS_CHECAGEM=sim): só demonstração, só fichas fictícias.'
    : 'Checagem de embargo desligada até o consentimento (#9). Para demonstração: EMBARGOS_CHECAGEM=sim.',
);
/** Loga o motivo da carga da base, nunca CPF. */
const registrarCarga = (motivo: Awaited<ReturnType<typeof embargos.recarregarSeMudou>>) => {
  if (motivo === 'recarregada') app.log.info('Base de embargos do Ibama carregada.');
  else if (motivo === 'ausente')
    app.log.warn(
      'Base de embargos do Ibama ausente: rode "pnpm --filter @produdoc/api embargos:atualizar".',
    );
  else if (motivo === 'ilegivel')
    app.log.error(
      'Base de embargos do Ibama ilegível (permissão ou caminho): confira EMBARGOS_BASE_ARQUIVO.',
    );
  else if (motivo === 'corrompida')
    app.log.error('Base de embargos do Ibama corrompida: gere-a de novo com embargos:atualizar.');
};
registrarCarga(await embargos.recarregarSeMudou());
const recarga = setInterval(
  () => void embargos.recarregarSeMudou().then(registrarCarga),
  configEmbargos.recargaMinutos * 60_000,
);
recarga.unref();
// Worker das caixas do WhatsApp (#47): novas tentativas e recuperação do que um reinício deixou preso.
// Sem sobreposição: uma varredura só começa quando a anterior terminou.
let varrendo = false;
const varredura = setInterval(() => {
  if (varrendo) return;
  varrendo = true;
  varrerCaixas()
    .catch((erro: unknown) =>
      app.log.error({ erro: resumoDoErro(erro) }, 'varredura das caixas falhou'),
    )
    .finally(() => {
      varrendo = false;
    });
}, dependencias.tentativas.varreduraMs);
varredura.unref();
app.addHook('onClose', async () => clearInterval(varredura));
if (postgres) {
  app.addHook('onClose', postgres.fechar);
  app.log.info({ migracoesAplicadas: postgres.migracoesAplicadas }, 'PostgreSQL conectado');
} else {
  app.log.warn('Sem DATABASE_URL: dados em memória, perdidos ao reiniciar.');
}

// O catálogo (modelo inicial de MT) não é dado de demonstração: sem ele nenhuma ficha tem checklist.
await new CarregarCatalogoInicial(dependencias.requisitos, dependencias.relogio).executar();

if (process.env.DADOS_FICTICIOS !== 'nao') {
  // Idempotente: salvar é upsert por id, então reiniciar não duplica.
  await carregarDadosFicticios(dependencias.repositorio, dependencias.requisitos);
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

// O que ficou guardado à espera do consentimento e venceu o prazo (#120).
const relatosVencidos = new ApagarRelatosRetidosVencidos(
  dependencias.repositorio,
  dependencias.relogio,
);
const limparRelatos = () =>
  relatosVencidos
    .executar()
    .catch((erro: unknown) =>
      app.log.error({ erro: resumoDoErro(erro) }, 'falha ao apagar relatos retidos'),
    );
await limparRelatos();
setInterval(() => void limparRelatos(), 3_600_000).unref();

const pastaDeAudios = process.env.AUDIO_PASTA;
if (pastaDeAudios) {
  const dias = diasDeRetencao(process.env.AUDIO_RETENCAO_DIAS);
  const limpar = () =>
    apagarAudiosVencidos(pastaDeAudios, dias, new Date()).catch((erro: unknown) =>
      app.log.error({ erro }, 'falha ao apagar áudios vencidos'),
    );
  await limpar();
  setInterval(limpar, 3_600_000).unref();
}

await app.listen({ port: Number(process.env.PORTA ?? 3333), host: '0.0.0.0' });
// O debug fica FORA da API principal: outra porta, só em loopback (nunca 0.0.0.0).
if (appDebug)
  await appDebug.listen({ port: debug.porta ?? PORTA_PADRAO_DO_DEBUG, host: '127.0.0.1' });
