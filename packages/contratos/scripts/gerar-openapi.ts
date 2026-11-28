import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gerarDocumentoOpenApi } from '../src/openapi';

const destino = fileURLToPath(new URL('../../../docs/contratos/openapi.json', import.meta.url));
writeFileSync(destino, `${JSON.stringify(gerarDocumentoOpenApi(), null, 2)}\n`);
console.log(`OpenAPI gerado em ${destino}`);
