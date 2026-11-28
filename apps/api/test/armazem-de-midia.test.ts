import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SEM_DOWNLOAD } from '@produdoc/aplicacao';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArmazemDeMidiaEvolution } from '../src/adaptadores/saida/armazem-de-midia-evolution';
import { armazemDoAmbiente } from '../src/composicao';

let pasta: string;
let servidor: Server;
let resposta = { status: 201, corpo: '' };
let pedido = { url: '', chave: '', corpo: '' };

beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'produdoc-midia-'));
  resposta = {
    status: 201,
    corpo: JSON.stringify({ base64: Buffer.from('voz').toString('base64') }),
  };
  servidor = createServer((req, res) => {
    let corpo = '';
    req.on('data', (parte) => (corpo += parte));
    req.on('end', () => {
      pedido = { url: req.url ?? '', chave: String(req.headers.apikey), corpo };
      res.writeHead(resposta.status).end(resposta.corpo);
    });
  });
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
});
afterEach(async () => {
  servidor.close();
  await rm(pasta, { recursive: true, force: true });
});

const env = () => ({
  WHATSAPP_MODO: 'evolution',
  EVOLUTION_URL: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/`,
  EVOLUTION_API_KEY: 'chave-falsa',
  EVOLUTION_INSTANCIA: 'produdoc',
  AUDIO_PASTA: pasta,
});

describe('ArmazemDeMidiaEvolution', () => {
  it('baixa pelo id e salva como <id>.ogg', async () => {
    expect(await armazemDoAmbiente(env()).baixarAudio('MSG1')).toBe('MSG1.ogg');
    expect(await readFile(join(pasta, 'MSG1.ogg'), 'utf8')).toBe('voz');
    expect(pedido).toEqual({
      url: '/chat/getBase64FromMediaMessage/produdoc',
      chave: 'chave-falsa',
      corpo: '{"message":{"key":{"id":"MSG1"}}}',
    });
  });

  it.each(['../x', 'a/b', '.oculto', '-x'])('recusa o id %s sem chamar a Evolution', async (id) => {
    pedido.url = '';
    await expect(armazemDoAmbiente(env()).baixarAudio(id)).rejects.toThrow();
    expect(pedido.url).toBe('');
  });

  it.each([
    [500, ''],
    [201, '{}'],
  ])('falha com HTTP %i e corpo %j', async (status, corpo) => {
    resposta = { status, corpo };
    await expect(armazemDoAmbiente(env()).baixarAudio('MSG2')).rejects.toThrow();
  });

  it('fora do modo evolution, ou sem pasta, não baixa nada', () => {
    expect(armazemDoAmbiente({})).toBe(SEM_DOWNLOAD);
    expect(armazemDoAmbiente({ ...env(), AUDIO_PASTA: '' })).toBe(SEM_DOWNLOAD);
    expect(armazemDoAmbiente(env())).toBeInstanceOf(ArmazemDeMidiaEvolution);
  });
});

describe('ArmazemDeMidiaEvolution: foto e PDF', () => {
  const comConteudo = (dados: Buffer) => {
    resposta = { status: 201, corpo: JSON.stringify({ base64: dados.toString('base64') }) };
    return armazemDoAmbiente({ ...env(), DOCUMENTOS_PASTA: pasta });
  };
  const jpeg = (bytes: number) =>
    Buffer.concat([Buffer.from('ffd8ff', 'hex'), Buffer.alloc(bytes - 3)]);
  const DEZ_MB = 10 * 1024 * 1024;

  it('salva com a extensão do conteúdo, até 10 MB', async () => {
    expect(await comConteudo(jpeg(DEZ_MB)).baixarArquivo('F1')).toEqual({ referencia: 'F1.jpg' });
    expect(await comConteudo(Buffer.from('%PDF-1.7')).baixarArquivo('F2')).toEqual({
      referencia: 'F2.pdf',
    });
  });

  it('recusa acima de 10 MB e formato desconhecido', async () => {
    expect(await comConteudo(jpeg(DEZ_MB + 1)).baixarArquivo('F3')).toEqual({
      recusado: 'grande-demais',
    });
    expect(await comConteudo(Buffer.from('MZ')).baixarArquivo('F4')).toEqual({
      recusado: 'formato-nao-aceito',
    });
  });

  it('sem pasta de documentos, não recebe', async () => {
    await expect(armazemDoAmbiente(env()).baixarArquivo('F5')).rejects.toThrow();
  });
});
