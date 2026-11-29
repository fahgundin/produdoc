import {
  CaixaDeEntradaEmMemoria,
  catalogoComSeed,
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

describe('webhook: uma fila por telefone (#117)', () => {
  const de = (numero: string, id: string) => upsert({ id, remoteJid: `${numero}@s.whatsapp.net` });

  /** O envio para `lento` só termina quando o teste solta. */
  const comEnvioPreso = (lento: string) => {
    const iniciados: string[] = [];
    let soltar = () => {};
    const preso = new Promise<void>((resolver) => (soltar = resolver));
    const mensageiro = {
      enviarTexto: async (telefone: string) => {
        iniciados.push(telefone);
        if (telefone === lento) await preso;
      },
    };
    const montado = montar({ mensageiro });
    const enviar = (payload: object) =>
      montado.app.inject({
        method: 'POST',
        url: '/webhooks/whatsapp',
        headers: { 'x-webhook-secret': SEGREDO },
        payload,
      });
    const assentar = () => new Promise((resolver) => setTimeout(resolver, 20));
    return { ...montado, iniciados, soltar: () => soltar(), enviar, assentar };
  };

  it('uma família demorada não segura a outra', async () => {
    const m = comEnvioPreso('556599990077');
    await m.enviar(de('556599990077', 'P1'));
    await m.enviar(de('556599990088', 'P2'));
    await m.assentar();
    expect(m.iniciados).toEqual(['556599990077', '556599990088']);
    m.soltar();
    await m.webhookOcioso();
  });

  it('a mesma família, com ou sem o nono dígito, é atendida uma mensagem por vez', async () => {
    const m = comEnvioPreso('556599990077');
    await m.enviar(de('556599990077', 'N1'));
    await m.enviar(de('5565999990077', 'N2'));
    await m.assentar();
    expect(m.iniciados).toHaveLength(1);
    m.soltar();
    await m.webhookOcioso();
    expect(m.iniciados).toHaveLength(2);
  });

  it('a varredura respeita a fila do telefone', async () => {
    const m = comEnvioPreso('556599990077');
    await m.enviar(de('556599990077', 'V1'));
    await m.assentar();
    await m.dependencias.caixaDeEntrada.registrar(
      'produdoc:V2',
      { tipo: 'texto', id: 'V2', telefone: '556599990077', texto: 'oi' },
      m.dependencias.relogio.agora(),
    );
    const varredura = m.varrerCaixas();
    await m.assentar();
    expect(m.iniciados).toHaveLength(1);
    m.soltar();
    await varredura;
    await m.webhookOcioso();
  });
});

describe('webhook: caixas de entrada e de saída (#47)', () => {
  const nova = (id: string) => upsert({ id });

  it('não conseguiu gravar a mensagem: responde 500 (a Evolution reenvia) e não atende', async () => {
    class CaixaQuebrada extends CaixaDeEntradaEmMemoria {
      override async registrar(): Promise<'nova' | 'repetida'> {
        throw new Error('banco fora');
      }
    }
    const { entregar, mensageiro, repositorio } = montar({ caixaDeEntrada: new CaixaQuebrada() });
    expect((await entregar(nova('Q1'))).statusCode).toBe(500);
    expect(mensageiro.enviadas).toHaveLength(0);
    expect(await repositorio.listar({})).toHaveLength(0);
  });

  it('a Evolution reenvia a mesma mensagem, até ao mesmo tempo: uma ficha e uma resposta', async () => {
    const { entregar, mensageiro, repositorio } = montar();
    await Promise.all([entregar(nova('R1')), entregar(nova('R1')), entregar(nova('R1'))]);
    await entregar(nova('R1'));
    expect(await repositorio.listar({})).toHaveLength(1);
    expect(mensageiro.enviadas).toHaveLength(1);
  });

  it('falha no atendimento: a mensagem fica na caixa e a varredura a atende depois da espera', async () => {
    const relogio = new RelogioFixo();
    const repositorio = new RepositorioDeFichasEmMemoria();
    const salvar = repositorio.salvar.bind(repositorio);
    let quebrar = true;
    repositorio.salvar = async (f) => {
      if (quebrar) throw new Error('banco fora 5565999990077');
      await salvar(f);
    };
    const { entregar, mensageiro, varrerCaixas, dependencias } = montar({
      relogio,
      repositorio,
      caixaDeEntrada: new CaixaDeEntradaEmMemoria(),
    });
    expect((await entregar(nova('F1'))).statusCode).toBe(200);
    expect(mensageiro.enviadas).toHaveLength(0);
    const entradas = dependencias.caixaDeEntrada as CaixaDeEntradaEmMemoria;
    expect(entradas.ver('produdoc:F1')).toMatchObject({ estado: 'falhou', erro: 'Error' });
    // Nada de telefone ou conteúdo no registro de erro.
    expect(JSON.stringify(entradas.ver('produdoc:F1')?.erro)).not.toContain('5565');

    quebrar = false;
    expect(await varrerCaixas()).toMatchObject({ atendidas: 0 });
    relogio.instante = new Date(relogio.instante.getTime() + 60_000);
    expect(await varrerCaixas()).toMatchObject({ atendidas: 1 });
    expect(mensageiro.enviadas).toHaveLength(1);
    expect(entradas.ver('produdoc:F1')).toMatchObject({ estado: 'concluida' });
    expect(entradas.ver('produdoc:F1')?.mensagem).toBeUndefined();
  });

  it('falha no envio: a ficha já mudou e a varredura só reenvia a resposta', async () => {
    const relogio = new RelogioFixo();
    const enviadas: string[] = [];
    let falhar = false;
    const mensageiro = {
      async enviarTexto(_t: string, texto: string) {
        if (falhar) throw new Error('rede');
        enviadas.push(texto);
      },
    };
    const { entregar, varrerCaixas, repositorio } = montar({ relogio, mensageiro });
    // O número novo aceita o consentimento (#9) com o envio funcionando.
    await entregar(nova('S0'));
    await entregar(upsert({ id: 'S0b' }, { conversation: 'sim' }));
    const antes = enviadas.length;
    const contar = async (tipo: string) => {
      const [f] = await repositorio.listar({});
      return f?.eventos.filter((e) => e.tipo === tipo).length ?? 0;
    };
    const recebidas = await contar('mensagem-recebida');

    falhar = true;
    await entregar(upsert({ id: 'S1' }, { conversation: 'tenho 10 hectares' }));
    expect(await contar('mensagem-recebida')).toBe(recebidas + 1);
    expect(enviadas).toHaveLength(antes);

    falhar = false;
    relogio.instante = new Date(relogio.instante.getTime() + 60_000);
    expect(await varrerCaixas()).toMatchObject({ enviadas: 1 });
    expect(enviadas).toHaveLength(antes + 1);
    expect(await contar('mensagem-recebida')).toBe(recebidas + 1);
    expect(await contar('mensagem-enviada')).toBeGreaterThanOrEqual(1);
  });
});

describe('foto e PDF pelo webhook (#14)', () => {
  it.each(['imageMessage', 'documentMessage'])(
    '%s vira arquivo do próximo documento',
    async (campo) => {
      const { entregar, mensageiro } = montar({ requisitos: await catalogoComSeed() });
      await entregar(upsert());
      await entregar(upsert({}, { conversation: 'sim' }));
      await entregar(upsert({}, { [campo]: {} }));
      expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/Isso é o quê/);
    },
  );
});
