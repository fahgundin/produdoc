import { describe, expect, it } from 'vitest';
import { gerarDocumentoOpenApi } from './openapi';
import { WebhookWhatsAppSchema } from './whatsapp';

describe('contratos', () => {
  it('gera um documento OpenAPI 3.1 com todas as rotas do MVP', () => {
    const doc = gerarDocumentoOpenApi();
    expect(doc.openapi).toBe('3.1.0');
    expect(
      Object.keys(doc.paths ?? {})
        .filter((p) => !p.startsWith('/debug/'))
        .sort(),
    ).toEqual([
      '/fichas',
      '/fichas/{id}',
      '/fichas/{id}/acessos',
      '/fichas/{id}/atribuicao',
      '/fichas/{id}/boas-vindas',
      '/fichas/{id}/checagens/embargo',
      '/fichas/{id}/dados/{campo}',
      '/fichas/{id}/dados/{campo}/confirmacao',
      '/fichas/{id}/documentos/{tipo}',
      '/fichas/{id}/etapa',
      '/fichas/{id}/mensagens',
      '/sessoes',
      '/sessoes/atual',
      '/webhooks/whatsapp',
    ]);
  });

  it('toda rota do painel exige sessão; login e webhook não', () => {
    const doc = gerarDocumentoOpenApi();
    const seguranca = Object.entries(doc.paths ?? {}).flatMap(([caminho, metodos]) =>
      Object.entries(metodos as Record<string, { security?: unknown[]; tags?: string[] }>).map(
        ([metodo, op]) => [`${metodo} ${caminho}`, Boolean(op.security?.length)] as const,
      ),
    );
    for (const [rota, exige] of seguranca) {
      const publica = rota.includes('/webhooks/') || rota === 'post /sessoes';
      expect([rota, exige]).toEqual([rota, !publica]);
    }
  });

  it('rotas de debug usam o esquema próprio, nunca a sessão do intermediário', () => {
    const doc = gerarDocumentoOpenApi();
    const debug = Object.entries(doc.paths ?? {}).filter(([p]) => p.startsWith('/debug/'));
    expect(debug.length).toBeGreaterThan(0);
    for (const [, metodos] of debug) {
      for (const op of Object.values(metodos as Record<string, { security?: unknown[] }>)) {
        expect(op.security).toEqual([{ debug: [] }]);
      }
    }
  });

  it('aceita payload da Evolution com campos extras', () => {
    const payload = {
      event: 'messages.upsert',
      instance: 'produdoc',
      data: {
        key: { remoteJid: '556599990001@s.whatsapp.net', fromMe: false, id: 'ABC' },
        pushName: 'Zé',
        messageType: 'conversation',
        message: { conversation: 'oi' },
        messageTimestamp: 1_764_350_000,
      },
      apikey: 'chave-ficticia',
    };
    expect(WebhookWhatsAppSchema.safeParse(payload).success).toBe(true);
  });
});
