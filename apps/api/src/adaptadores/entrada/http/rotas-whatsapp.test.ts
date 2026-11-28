import type { AtenderMensagemWhatsApp } from '@produdoc/aplicacao';
import { describe, expect, it } from 'vitest';
import { processarWebhook, resumoParaLog } from './rotas-whatsapp';

describe('resumoParaLog', () => {
  it('nunca leva o texto da mensagem para o log', () => {
    const resumo = resumoParaLog({
      acao: 'encaminhado-para-humano',
      fichaId: 'f1',
      texto: 'meu cpf é 529.982.247-25',
    });
    expect(resumo).toEqual({ acao: 'encaminhado-para-humano', fichaId: 'f1' });
    expect(resumoParaLog({ acao: 'ignorada', motivo: 'TELEFONE_INVALIDO' })).toEqual({
      acao: 'ignorada',
    });
  });
});

describe('processarWebhook', () => {
  it('entrega o key.id ao caso de uso, para ignorar entregas repetidas', async () => {
    const recebidas: unknown[] = [];
    const atender = {
      executar: async (mensagem: unknown) => {
        recebidas.push(mensagem);
        return { acao: 'ignorada' as const, motivo: 'x' };
      },
    } as unknown as AtenderMensagemWhatsApp;
    await processarWebhook(
      {
        event: 'messages.upsert',
        instance: 'produdoc',
        data: {
          key: { remoteJid: '5565999990001@s.whatsapp.net', fromMe: false, id: 'MSG1' },
          message: { conversation: 'oi' },
        },
      },
      atender,
    );
    expect(recebidas).toEqual([
      { id: 'MSG1', telefone: '5565999990001', tipo: 'texto', texto: 'oi' },
    ]);
  });
});
