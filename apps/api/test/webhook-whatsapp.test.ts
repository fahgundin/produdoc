import {
  ExtratorFixo,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
} from '@produdoc/aplicacao/testes';
import { describe, expect, it } from 'vitest';
import { montarApp, type Dependencias } from '../src/composicao';

const SEGREDO = 'segredo-de-teste';

const montar = (sobrescritas: Partial<Dependencias> = {}) => {
  const mensageiro = new MensageiroEspiao();
  const repositorio = new RepositorioDeFichasEmMemoria();
  const montado = montarApp({
    repositorio,
    mensageiro,
    ids: new GeradorDeIdSequencial(),
    relogio: new RelogioFixo(),
    segredoDoWebhookWhatsApp: SEGREDO,
    log: false,
    ...sobrescritas,
  });
  const entregar = async (payload: object, segredo: string | undefined = SEGREDO) => {
    const resposta = await montado.app.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      headers: segredo === undefined ? {} : { 'x-webhook-secret': segredo },
      payload,
    });
    await montado.webhookOcioso();
    return resposta;
  };
  return { ...montado, mensageiro, repositorio, entregar };
};

let sequencia = 0;
const upsert = (
  chave: Record<string, unknown> = {},
  message: Record<string, unknown> = { conversation: 'oi' },
) => ({
  event: 'messages.upsert',
  instance: 'produdoc',
  data: {
    key: {
      remoteJid: '556599990077@s.whatsapp.net',
      fromMe: false,
      id: `MSG${(sequencia += 1)}`,
      ...chave,
    },
    pushName: 'Seu Zé',
    message,
  },
});

describe('webhook da Evolution API', () => {
  it('descarta número fora da lista: não cria ficha nem responde', async () => {
    const { entregar, mensageiro, repositorio } = montar({ numeroPermitido: () => false });
    expect((await entregar(upsert())).statusCode).toBe(200);
    expect(mensageiro.enviadas).toEqual([]);
    expect(await repositorio.buscarPorTelefone('5565999990077')).toBeUndefined();
  });

  it('número novo cria ficha e responde ao identificador recebido, sem o nono dígito', async () => {
    const { entregar, mensageiro, repositorio } = montar();
    expect((await entregar(upsert())).statusCode).toBe(200);
    expect(mensageiro.enviadas.map((m) => m.telefone)).toEqual(['556599990077']);
    const ficha = await repositorio.buscarPorTelefone('5565999990077');
    expect(ficha?.nomeResponsavel).toBe('Agricultor(a)');

    await entregar(upsert({}, { conversation: 'sim' }));
    const depois = await repositorio.buscarPorTelefone('5565999990077');
    expect(depois?.nomeResponsavel).toBe('Seu Zé');
    expect(depois?.consentiu).toBe(true);
  });

  it.each([
    ['sem segredo', ''],
    ['com segredo errado', 'outro'],
  ])('recusa requisição %s', async (_, segredo) => {
    const { entregar, mensageiro } = montar();
    expect((await entregar(upsert(), segredo)).statusCode).toBe(401);
    expect(mensageiro.enviadas).toEqual([]);
  });

  it('sem segredo configurado, recusa tudo', async () => {
    const { entregar } = montar({ segredoDoWebhookWhatsApp: '' });
    expect((await entregar(upsert(), '')).statusCode).toBe(401);
  });

  it.each([
    ['enviada por nós', upsert({ fromMe: true })],
    ['de grupo', upsert({ remoteJid: '120363000000000000@g.us' })],
    ['de status', upsert({ remoteJid: 'status@broadcast' })],
    ['só com LID, sem telefone', upsert({ remoteJid: '123456789012345@lid' })],
    ['de tipo não suportado', upsert({}, { stickerMessage: {} })],
    [
      'de outro evento',
      { event: 'connection.update', instance: 'produdoc', data: { state: 'open' } },
    ],
    ['fora do contrato', { foo: 1 }],
  ])('responde 200 e ignora mensagem %s', async (_, payload) => {
    const { entregar, mensageiro } = montar();
    expect((await entregar(payload)).statusCode).toBe(200);
    expect(mensageiro.enviadas).toEqual([]);
  });

  it('com LID, usa o telefone de remoteJidAlt', async () => {
    const { entregar, mensageiro } = montar();
    await entregar(
      upsert({ remoteJid: '123456789012345@lid', remoteJidAlt: '556599990088@s.whatsapp.net' }),
    );
    expect(mensageiro.enviadas[0]?.telefone).toBe('556599990088');
  });

  it('reconhece texto estendido e áudio', async () => {
    const { entregar, mensageiro } = montar();
    await entregar(upsert({}, { extendedTextMessage: { text: 'oi' } }));
    await entregar(
      upsert({ remoteJid: '556599990066@s.whatsapp.net' }, { audioMessage: { ptt: true } }),
    );
    expect(mensageiro.enviadas.map((m) => m.telefone)).toEqual(['556599990077', '556599990066']);
  });

  it('áudio de número novo, sem transcrição configurada: pede o consentimento sem derrubar', async () => {
    const { entregar, mensageiro } = montar();
    expect((await entregar(upsert({}, { audioMessage: { ptt: true } }))).statusCode).toBe(200);
    expect(mensageiro.enviadas[0]?.texto).toMatch(/SIM ou NÃO, escrevendo ou por áudio/);
  });

  it('não atende duas vezes o mesmo key.id', async () => {
    const { entregar, mensageiro } = montar();
    const payload = upsert();
    await entregar(payload);
    expect((await entregar(payload)).statusCode).toBe(200);
    expect(mensageiro.enviadas).toHaveLength(1);
  });

  it('responde 200 antes de terminar o atendimento, e atende na ordem de chegada', async () => {
    let liberar = () => {};
    const trava = new Promise<void>((ok) => (liberar = ok));
    const enviadas: string[] = [];
    const { app, webhookOcioso } = montar({
      mensageiro: {
        enviarTexto: async (telefone) => {
          await trava;
          enviadas.push(telefone);
        },
      },
    });
    for (const remoteJid of ['556599990001@s.whatsapp.net', '556599990002@s.whatsapp.net']) {
      const resposta = await app.inject({
        method: 'POST',
        url: '/webhooks/whatsapp',
        headers: { 'x-webhook-secret': SEGREDO },
        payload: upsert({ remoteJid }),
      });
      expect(resposta.statusCode).toBe(200);
    }
    expect(enviadas).toEqual([]);
    liberar();
    await webhookOcioso();
    expect(enviadas).toEqual(['556599990001', '556599990002']);
  });

  it('falha em uma mensagem não impede a seguinte', async () => {
    let falhar = true;
    const enviadas: string[] = [];
    const { entregar } = montar({
      mensageiro: {
        enviarTexto: async (telefone) => {
          if (falhar) {
            falhar = false;
            throw new Error('falha no envio');
          }
          enviadas.push(telefone);
        },
      },
    });
    await entregar(upsert());
    await entregar(upsert({ remoteJid: '556599990066@s.whatsapp.net' }));
    expect(enviadas).toEqual(['556599990066']);
  });
});

describe('relato do agricultor pelo webhook (#11)', () => {
  it('o que o agricultor conta vira rascunho na ficha; o incerto sai marcado para revisão', async () => {
    const { entregar, repositorio } = montar();
    await entregar(upsert());
    await entregar(upsert({}, { conversation: 'sim' }));
    await entregar(
      upsert({}, { conversation: 'a terra é arrendada, uns 30 hectares, tiro leite' }),
    );
    const ficha = await repositorio.buscarPorTelefone('5565999990077');
    expect(ficha?.dados.campo('tipoDePosse')).toMatchObject({
      valor: 'arrendada',
      origem: 'texto',
      confirmacao: 'rascunho',
    });
    expect(ficha?.dados.campo('areaHectares')).toMatchObject({ valor: 30, precisaRevisao: true });
    expect(ficha?.dados.campo('atividades')?.precisaRevisao).toBeFalsy();
  });

  describe('extrator externo (Claude) só para ficha fictícia, até o consentimento (#9)', () => {
    const area = () =>
      new ExtratorFixo({
        sugestoes: [{ campo: 'areaHectares', valor: 10, confianca: 0.9, trecho: 'dez hectares' }],
        naoSabe: [],
      });

    it('ficha REAL: a fala nunca chega ao extrator externo, que só usa as regras', async () => {
      const externo = area();
      const { entregar, repositorio } = montar({ extratorExterno: externo });
      await entregar(upsert()); // 5565999990077: fora da faixa fictícia
      await entregar(upsert({}, { conversation: 'sim' }));
      await entregar(upsert({}, { conversation: 'tenho 7 hectares' }));
      expect(externo.pedidos).toHaveLength(0);
      const ficha = await repositorio.buscarPorTelefone('5565999990077');
      expect(ficha?.dados.campo('areaHectares')?.valor).toBe(7); // veio das regras
    });

    it('ficha FICTÍCIA: o extrator externo é usado', async () => {
      const externo = area();
      const { entregar, repositorio } = montar({ extratorExterno: externo });
      const jid = { remoteJid: '5565999990900@s.whatsapp.net' };
      await entregar(upsert(jid));
      await entregar(upsert(jid, { conversation: 'sim' }));
      await entregar(upsert(jid, { conversation: 'oi, tudo bem' }));
      expect(externo.pedidos.length).toBeGreaterThan(0);
      const ficha = await repositorio.buscarPorTelefone('5565999990900');
      expect(ficha?.dados.campo('areaHectares')?.valor).toBe(10);
    });
  });

  it('campo já preenchido pelo intermediário não é pedido ao extrator e o atendimento segue', async () => {
    const { entregar, repositorio, mensageiro } = montar();
    await entregar(upsert());
    await entregar(upsert({}, { conversation: 'sim' }));
    const ficha = (await repositorio.buscarPorTelefone('5565999990077'))!;
    ficha.registrarDado('tipoDePosse', 'propria', 'intermediario', new Date());
    await repositorio.salvar(ficha);
    await entregar(upsert({}, { conversation: 'a terra é arrendada' }));
    const depois = await repositorio.buscarPorTelefone('5565999990077');
    expect(depois?.dados.campo('tipoDePosse')?.valor).toBe('propria');
    expect(mensageiro.enviadas).toHaveLength(3);
  });
});

describe('foto e PDF pelo webhook (#14)', () => {
  it.each(['imageMessage', 'documentMessage'])(
    '%s vira arquivo do próximo documento',
    async (campo) => {
      const { entregar, mensageiro } = montar();
      await entregar(upsert());
      await entregar(upsert({}, { conversation: 'sim' }));
      await entregar(upsert({}, { [campo]: {} }));
      expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/Isso é o quê/);
    },
  );
});
