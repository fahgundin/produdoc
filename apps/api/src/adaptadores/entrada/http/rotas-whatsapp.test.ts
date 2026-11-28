import { describe, expect, it } from 'vitest';
import { extrairMensagens, resumoParaLog } from './rotas-whatsapp';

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

describe('extrairMensagens', () => {
  it('leva o id da mensagem da Meta, para ignorar entregas repetidas', () => {
    const mensagens = extrairMensagens({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              value: {
                messages: [
                  {
                    from: '5565999990001',
                    id: 'wamid.1',
                    timestamp: '1',
                    type: 'text',
                    text: { body: 'oi' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(mensagens).toEqual([
      { id: 'wamid.1', telefone: '5565999990001', tipo: 'texto', texto: 'oi' },
    ]);
  });
});
