import type { FastifyInstance } from 'fastify';

/**
 * Corpo vazio com `content-type: application/json` vale como "sem corpo": os painéis mandam o cabeçalho
 * em toda requisição, inclusive nos POST que não levam nada (#129). Rota que exige corpo continua
 * recusando, pela validação do contrato (422). Corpo preenchido segue no leitor padrão do Fastify, que
 * barra `__proto__` e `constructor`.
 */
export function aceitarCorpoJsonVazio(app: FastifyInstance): void {
  const lerJson = app.getDefaultJsonParser('error', 'error');
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, corpo, concluir) => {
    if (corpo === '') concluir(null, undefined);
    else void lerJson(req, corpo as string, concluir);
  });
}
