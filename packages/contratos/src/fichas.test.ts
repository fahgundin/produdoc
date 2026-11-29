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
      '/colegas',
      '/fichas',
      '/fichas/{id}',
      '/fichas/{id}/acessos',
      '/fichas/{id}/acoes',
      '/fichas/{id}/acoes/andamento',
      '/fichas/{id}/acoes/{acaoId}',
      '/fichas/{id}/acoes/{acaoId}/estado',
      '/fichas/{id}/atribuicao',
      '/fichas/{id}/avaliacoes-ambientais',
      '/fichas/{id}/avaliacoes-ambientais/resumo',
      '/fichas/{id}/avaliacoes-ambientais/{avaliacaoId}/verificacoes',
      '/fichas/{id}/boas-vindas',
      '/fichas/{id}/bot/retomar',
      '/fichas/{id}/checagens/embargo',
      '/fichas/{id}/checklist/itens',
      '/fichas/{id}/checklist/itens/{itemId}',
      '/fichas/{id}/checklist/itens/{itemId}/dispensa',
      '/fichas/{id}/checklist/itens/{itemId}/orientacao',
      '/fichas/{id}/checklist/itens/{itemId}/unidades-de-atendimento',
      '/fichas/{id}/checklist/montagem',
      '/fichas/{id}/dados/{campo}',
      '/fichas/{id}/dados/{campo}/audio',
      '/fichas/{id}/dados/{campo}/confirmacao',
      '/fichas/{id}/dados/{campo}/perguntar-novamente',
      '/fichas/{id}/documentos/{itemId}',
      '/fichas/{id}/etapa',
      '/fichas/{id}/exportacao',
      '/fichas/{id}/impedimentos',
      '/fichas/{id}/impedimentos/resumo',
      '/fichas/{id}/impedimentos/{impedimentoId}',
      '/fichas/{id}/impedimentos/{impedimentoId}/estado',
      '/fichas/{id}/mensagens',

      '/instituicoes',
      '/instituicoes/minha',
      '/leads',
      '/leads/{id}/assumir',
      '/leads/{id}/atribuicao',
      '/leads/{id}/descartar',
      '/leads/{id}/reencaminhar',
      '/modelos-de-checklist',
      '/modelos-de-checklist/{id}',
      '/modelos-de-checklist/{id}/situacao',
      '/orientacoes',
      '/orientacoes/{id}',
      '/orientacoes/{id}/publicacao',
      '/orientacoes/{id}/rascunho',
      '/orientacoes/{id}/retirada',
      '/orientacoes/{id}/versoes/{versao}',
      '/requisitos',
      '/requisitos/previsao-de-aplicabilidade',
      '/requisitos/{id}',
      '/requisitos/{id}/situacao',
      '/sessoes',
      '/sessoes/atual',
      '/unidades-de-atendimento',
      '/unidades-de-atendimento/busca-externa',
      '/unidades-de-atendimento/{id}',
      '/unidades-de-atendimento/{id}/publicacao',
      '/unidades-de-atendimento/{id}/retirada',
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

  it('a rota de embargo declara os 403 e os 503 com os códigos estáveis', () => {
    const doc = gerarDocumentoOpenApi();
    const post = (
      doc.paths?.['/fichas/{id}/checagens/embargo'] as {
        post: { responses: Record<string, { description: string }> };
      }
    ).post;
    const descricao = (status: string): string => post.responses[status]?.description ?? '';
    expect(descricao('403')).toContain('CHECAGEM_DE_EMBARGO_DESLIGADA');
    expect(descricao('403')).toContain('CHECAGEM_SO_FICHA_FICTICIA');
    expect(descricao('503')).toContain('BASE_DE_EMBARGOS_INDISPONIVEL');
    expect(descricao('503')).toContain('BASE_DE_EMBARGOS_DESATUALIZADA');
    expect(descricao('422')).toContain('CPF_NAO_INFORMADO');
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
