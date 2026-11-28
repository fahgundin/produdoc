import { parseArgs } from 'node:util';
import { caminhoDaBaseDeEmbargos } from './composicao';
import {
  atualizarBaseDeEmbargos,
  URL_DOS_TERMOS_DE_EMBARGO,
} from './adaptadores/saida/embargos-ibama/atualizar';

/**
 * Carga da base de embargos do Ibama. É o ÚNICO ponto que usa a rede para isso, e só roda quando alguém
 * o chama: `pnpm --filter @produdoc/api embargos:atualizar` (docs/integracoes/embargos-ibama.md).
 *
 *   --arquivo <csv>          lê um CSV local no formato do Ibama (ex.: dados/termo_de_embargo_amostra.csv)
 *   --data-da-base AAAA-MM-DD  força a data da base
 */
const escrever = (texto: string) => process.stdout.write(`${texto}\n`);
const { values } = parseArgs({
  options: { arquivo: { type: 'string' }, 'data-da-base': { type: 'string' } },
});
const destino = caminhoDaBaseDeEmbargos();
const url = process.env.EMBARGOS_IBAMA_URL ?? URL_DOS_TERMOS_DE_EMBARGO;
const dataDaBase = values['data-da-base'];

escrever(
  values.arquivo ? `Indexando ${values.arquivo}...` : `Baixando ${url} (cerca de 215 MB)...`,
);
const resultado = await atualizarBaseDeEmbargos({
  origem: values.arquivo ? { arquivo: values.arquivo } : { url },
  destino,
  ...(dataDaBase ? { dataDaBase } : {}),
});
escrever(
  `Base de ${resultado.dataDaBase} gravada em ${destino}: ${resultado.termos} termos ativos. ` +
    'A API em execução recarrega sozinha.',
);
