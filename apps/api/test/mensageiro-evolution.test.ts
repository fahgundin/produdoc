import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { MensageiroEspiao, RelogioFixo } from '@produdoc/aplicacao/testes';
import { afterEach, describe, expect, it } from 'vitest';
import { MensageiroConsole } from '../src/adaptadores/saida/mensageiro-console';
import { MensageiroEvolution } from '../src/adaptadores/saida/mensageiro-evolution';
import { MensageiroRestrito } from '../src/adaptadores/saida/mensageiro-restrito';
import { numerosPermitidosDoAmbiente } from '../src/numeros-permitidos';
import { mensageiroDoAmbiente } from '../src/composicao';

interface Pedido {
  url: string;
  headers: IncomingHttpHeaders;
  corpo: { number: string; text: string; delay: number };
}

const fechar: (() => void)[] = [];
afterEach(() => fechar.splice(0).forEach((f) => f()));

/** Evolution falsa: guarda os pedidos e responde com o status da vez (201 por padrão). */
const evolutionFalsa = async (...status: number[]) => {
  const pedidos: Pedido[] = [];
  const servidor = createServer((req, res) => {
    let corpo = '';
    req.on('data', (parte) => (corpo += String(parte)));
    req.on('end', () => {
      pedidos.push({ url: req.url ?? '', headers: req.headers, corpo: JSON.parse(corpo) });
      res.writeHead(status.shift() ?? 201).end('{}');
    });
  });
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
  fechar.push(() => servidor.close());
  return { pedidos, url: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}` };
};

const mensageiro = (url: string, porMinuto?: number, aleatorio = () => 0.5) => {
  const relogio = new RelogioFixo();
  const esperas: number[] = [];
  const esperar = async (ms: number) => {
    esperas.push(ms);
    relogio.instante = new Date(relogio.instante.getTime() + ms);
  };
  return {
    esperas,
    envio: new MensageiroEvolution(
      { url, apiKey: 'chave-de-teste', instancia: 'produdoc', ...(porMinuto && { porMinuto }) },
      { relogio, esperar, aleatorio },
    ),
  };
};

describe('MensageiroEvolution', () => {
  it('envia o texto pela instância, ao número recebido, com a chave no cabeçalho', async () => {
    const { pedidos, url } = await evolutionFalsa();
    await mensageiro(url).envio.enviarTexto('556599990077', 'oi');
    expect(pedidos[0]?.url).toBe('/message/sendText/produdoc');
    expect(pedidos[0]?.headers.apikey).toBe('chave-de-teste');
    expect(pedidos[0]?.corpo).toMatchObject({ number: '556599990077', text: 'oi' });
  });

  it('pede espera maior para texto maior e variável para o mesmo texto', async () => {
    const { pedidos, url } = await evolutionFalsa();
    const sorteios = [0.5, 0.5, 0.9];
    const { envio } = mensageiro(url, undefined, () => sorteios.shift() ?? 0.5);
    await envio.enviarTexto('556599990077', 'oi');
    await envio.enviarTexto('556599990077', 'a'.repeat(100));
    await envio.enviarTexto('556599990077', 'oi');
    const [curto, longo, outro] = pedidos.map((p) => p.corpo.delay);
    expect(longo).toBeGreaterThan(curto!);
    expect(outro).not.toBe(curto);
  });

  it('respeita o limite por minuto', async () => {
    const { pedidos, url } = await evolutionFalsa();
    const { envio, esperas } = mensageiro(url, 2);
    await Promise.all(['1', '2', '3'].map((t) => envio.enviarTexto('556599990077', t)));
    expect(pedidos.map((p) => p.corpo.text)).toEqual(['1', '2', '3']);
    expect(esperas).toEqual([60_000]);
  });

  it('falha sem repetir o envio, sem expor telefone ou texto, e segue a fila', async () => {
    const { pedidos, url } = await evolutionFalsa(500);
    const { envio } = mensageiro(url);
    const falha = envio.enviarTexto('556599990077', 'segredo da família');
    const seguinte = envio.enviarTexto('556599990077', 'depois');
    await expect(falha).rejects.toThrow('Evolution respondeu HTTP 500');
    await seguinte;
    expect(pedidos).toHaveLength(2);
  });
});

describe('mensageiroDoAmbiente', () => {
  const completo = {
    WHATSAPP_MODO: 'evolution',
    EVOLUTION_URL: 'http://127.0.0.1:8080',
    EVOLUTION_API_KEY: 'k',
    EVOLUTION_INSTANCIA: 'produdoc',
    EVOLUTION_WEBHOOK_SECRET: 's',
    WHATSAPP_NUMEROS_PERMITIDOS: '556599990077',
  };

  it('usa o console por padrão e a Evolution quando pedido', () => {
    expect(mensageiroDoAmbiente({}, new RelogioFixo())).toBeInstanceOf(MensageiroConsole);
    expect(mensageiroDoAmbiente(completo, new RelogioFixo())).toBeInstanceOf(MensageiroRestrito);
  });

  it('recusa subir com modo desconhecido ou configuração incompleta', () => {
    expect(() => mensageiroDoAmbiente({ WHATSAPP_MODO: 'x' }, new RelogioFixo())).toThrow(
      'WHATSAPP_MODO',
    );
    expect(() =>
      mensageiroDoAmbiente({ ...completo, EVOLUTION_WEBHOOK_SECRET: '' }, new RelogioFixo()),
    ).toThrow('EVOLUTION_WEBHOOK_SECRET');
  });
});

describe('lista de números permitidos', () => {
  const evolution = { WHATSAPP_MODO: 'evolution' };

  it('é obrigatória com a Evolution e recusa número inválido, sem repeti-lo no erro', () => {
    for (const lista of [undefined, '', ' , ']) {
      expect(() =>
        numerosPermitidosDoAmbiente({ ...evolution, WHATSAPP_NUMEROS_PERMITIDOS: lista }),
      ).toThrow('WHATSAPP_NUMEROS_PERMITIDOS');
    }
    const invalida = () =>
      numerosPermitidosDoAmbiente({ WHATSAPP_NUMEROS_PERMITIDOS: '556599990077,12345' });
    expect(invalida).toThrow('item 2');
    expect(invalida).not.toThrow('12345');
  });

  it('sem Evolution e sem lista, não restringe', () => {
    expect(numerosPermitidosDoAmbiente({})('556599990077')).toBe(true);
  });

  it('reconhece o número com ou sem o nono dígito e com pontuação', () => {
    const permitido = numerosPermitidosDoAmbiente({
      WHATSAPP_NUMEROS_PERMITIDOS: '55 65 9999-0077, 5565999990078',
    });
    expect(['556599990077', '5565999990077', '556599990078'].map(permitido)).toEqual([
      true,
      true,
      true,
    ]);
    expect(['556699990077', '556599990079', 'abc'].map(permitido)).toEqual([false, false, false]);
  });

  it('o mensageiro restrito só envia a número permitido', async () => {
    const espiao = new MensageiroEspiao();
    const envio = new MensageiroRestrito(espiao, (t) => t === '556599990077');
    await envio.enviarTexto('556599990077', 'oi');
    const recusado = envio.enviarTexto('556599990079', 'oi');
    await expect(recusado).rejects.toThrow('fora da lista');
    await expect(recusado).rejects.not.toThrow('556599990079');
    expect(espiao.enviadas.map((m) => m.telefone)).toEqual(['556599990077']);
  });
});
