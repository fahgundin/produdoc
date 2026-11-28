import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { atualizarBaseDeEmbargos } from '../src/adaptadores/saida/embargos-ibama/atualizar';
import { gravarBase, lerBase } from '../src/adaptadores/saida/embargos-ibama/base';
import { ConsultaDeEmbargosEmArquivo } from '../src/adaptadores/saida/embargos-ibama/consulta-em-arquivo';
import { registrosCsv } from '../src/adaptadores/saida/embargos-ibama/csv';
import { indexarTermos } from '../src/adaptadores/saida/embargos-ibama/indexar';

const AMOSTRA = join(import.meta.dirname, '../dados/termo_de_embargo_amostra.csv');
// CPFs e CNPJ de teste da amostra fictícia.
const CPF_COM_DOIS_TERMOS = '11144477735';
const CPF_CANCELADO = '12345678909';
const CPF_DESEMBARGADO = '39053344705';
const CPF_FORMATADO_NA_BASE = '52998224725';
const CNPJ = '11222333000181';

async function* pedacos(texto: string, tamanho: number) {
  for (let i = 0; i < texto.length; i += tamanho) yield texto.slice(i, i + tamanho);
}

describe('registrosCsv', () => {
  it('lê campos com aspas, delimitador e quebra de linha dentro do campo, em pedaços pequenos', async () => {
    const texto = '﻿"A";"B"\r\n"1";"x;y\nz"\r\n"2";"""q"""\r\n';
    const lidos = [];
    for await (const r of registrosCsv(pedacos(texto, 3))) lidos.push(r);
    expect(lidos).toEqual([
      { A: '1', B: 'x;y\nz' },
      { A: '2', B: '"q"' },
    ]);
  });

  it('aceita campos sem aspas e última linha sem quebra', async () => {
    const lidos = [];
    for await (const r of registrosCsv(pedacos('A;B\n1;2\n3;4', 100))) lidos.push(r);
    expect(lidos).toEqual([
      { A: '1', B: '2' },
      { A: '3', B: '4' },
    ]);
  });
});

describe('indexarTermos (amostra fictícia no formato do Ibama)', () => {
  const indexar = () =>
    indexarTermos(registrosCsv(createReadStream(AMOSTRA, { encoding: 'utf-8' })), '2026-11-27');

  it('guarda só embargos ativos com documento, e nada de nome', async () => {
    const termos = await indexar();
    expect(termos.map((t) => t.documento).sort()).toEqual(
      [CPF_COM_DOIS_TERMOS, CPF_COM_DOIS_TERMOS, CNPJ, CPF_FORMATADO_NA_BASE].sort(),
    );
    expect(JSON.stringify(termos)).not.toMatch(/FICTICIA|EMPRESA|Sitio|Quebra/);
  });

  it('monta o número com a série e traz data, UF e município', async () => {
    const termos = await indexar();
    expect(termos.filter((t) => t.documento === CPF_COM_DOIS_TERMOS)).toEqual([
      {
        documento: CPF_COM_DOIS_TERMOS,
        numero: '569404-E',
        data: '2025-01-10',
        uf: 'MT',
        municipio: 'Poconé',
      },
      {
        documento: CPF_COM_DOIS_TERMOS,
        numero: '9P6RV2KM',
        data: '2026-11-26',
        uf: 'MT',
        municipio: 'Poconé',
      },
    ]);
  });

  it('descarta data posterior à data da base (erro conhecido de digitação na base)', async () => {
    const termos = await indexar();
    const t = termos.find((x) => x.documento === CPF_FORMATADO_NA_BASE);
    expect(t).toBeDefined();
    expect(t).not.toHaveProperty('data');
  });
});

describe('indexarTermos: cabeçalho do CSV', () => {
  const csv = async (troca?: (cabecalho: string) => string) => {
    const texto = await readFile(AMOSTRA, 'utf-8');
    const [cabecalho, ...resto] = texto.split('\n');
    return [troca ? troca(cabecalho ?? '') : cabecalho, ...resto].join('\n');
  };
  const indexar = async (texto: string) =>
    indexarTermos(registrosCsv(pedacos(texto, 4096)), '2026-11-27');

  it.each(['SIT_DESEMBARGO', 'SIT_CANCELADO', 'DES_STATUS_FORMULARIO', 'CPF_CNPJ_EMBARGADO'])(
    'recusa a carga se a coluna %s sumir ou for renomeada (nunca tudo ativo)',
    async (coluna) => {
      const texto = await csv((c) => c.replace(`"${coluna}"`, `"${coluna}_NOVA"`));
      await expect(indexar(texto)).rejects.toThrow(new RegExp(`${coluna}`));
    },
  );

  it('o erro lista todas as colunas que faltam', async () => {
    const texto = await csv((c) => c.replace('"UF"', '"X"').replace('"MUNICIPIO"', '"Y"'));
    await expect(indexar(texto)).rejects.toThrow(/UF.*MUNICIPIO|MUNICIPIO.*UF/);
  });

  it('cabeçalho íntegro continua carregando', async () => {
    expect((await indexar(await csv())).length).toBe(4);
  });
});

describe('ConsultaDeEmbargosEmArquivo e atualização da base', () => {
  let pasta: string;
  let destino: string;
  beforeEach(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'produdoc-embargos-'));
    destino = join(pasta, 'base.json');
  });
  afterEach(async () => {
    await rm(pasta, { recursive: true, force: true });
  });

  const gerar = () =>
    atualizarBaseDeEmbargos({ origem: { arquivo: AMOSTRA }, destino, dataDaBase: '2026-11-27' });

  it('sem arquivo de base: indisponível (nunca "sem embargo")', async () => {
    const consulta = new ConsultaDeEmbargosEmArquivo(destino);
    await expect(consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS)).rejects.toMatchObject({
      codigo: 'BASE_DE_EMBARGOS_INDISPONIVEL',
    });
  });

  it('distingue base ausente de corrompida, e a corrompida sem base anterior dá erro claro', async () => {
    const consulta = new ConsultaDeEmbargosEmArquivo(destino);
    expect(await consulta.recarregarSeMudou()).toBe('ausente');
    await writeFile(destino, '{ quebrado');
    expect(await consulta.recarregarSeMudou()).toBe('corrompida');
    await expect(consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS)).rejects.toMatchObject({
      codigo: 'BASE_DE_EMBARGOS_INDISPONIVEL',
      message: expect.stringContaining('corrompida'),
    });
  });

  it('duas cargas simultâneas compartilham a mesma leitura', async () => {
    await gerar();
    const consulta = new ConsultaDeEmbargosEmArquivo(destino);
    const [a, b] = await Promise.all([consulta.recarregarSeMudou(), consulta.recarregarSeMudou()]);
    expect([a, b]).toEqual(['recarregada', 'recarregada']);
    expect(await consulta.recarregarSeMudou()).toBe('inalterada');
    // Sem a carga compartilhada cada chamada leria o arquivo e devolveria uma promessa própria.
    const p1 = consulta.recarregarSeMudou();
    const p2 = consulta.recarregarSeMudou();
    expect(p2).toBe(p1);
    await p1;
  });

  it('base mais velha que o limite → BASE_DE_EMBARGOS_DESATUALIZADA, nunca conferido', async () => {
    await gerar(); // base de 2026-11-27
    const em = (dia: string) => () => new Date(`${dia}T12:00:00Z`);
    const dentro = new ConsultaDeEmbargosEmArquivo(destino, {
      idadeMaximaDias: 7,
      agora: em('2026-12-04'),
    });
    expect((await dentro.consultarPorCpf(CPF_COM_DOIS_TERMOS)).termos).toHaveLength(2);
    const velha = new ConsultaDeEmbargosEmArquivo(destino, {
      idadeMaximaDias: 7,
      agora: em('2026-12-05'),
    });
    await expect(velha.consultarPorCpf(CPF_COM_DOIS_TERMOS)).rejects.toMatchObject({
      codigo: 'BASE_DE_EMBARGOS_DESATUALIZADA',
    });
  });

  it('consulta por CPF: devolve termos ativos e a data da base', async () => {
    await gerar();
    const consulta = new ConsultaDeEmbargosEmArquivo(destino);
    const r = await consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS);
    expect(r.dataDaBase).toBe('2026-11-27');
    expect(r.termos.map((t) => t.numero)).toEqual(['569404-E', '9P6RV2KM']);
    expect(r.termos[0]).toEqual({
      numero: '569404-E',
      data: '2025-01-10',
      uf: 'MT',
      municipio: 'Poconé',
    });
  });

  it('CPF sem termo ativo (cancelado, desembargado ou ausente) volta vazio', async () => {
    await gerar();
    const consulta = new ConsultaDeEmbargosEmArquivo(destino);
    for (const cpf of [CPF_CANCELADO, CPF_DESEMBARGADO, '00000000191']) {
      expect((await consulta.consultarPorCpf(cpf)).termos).toEqual([]);
    }
  });

  it('acha CPF que a base publica com pontuação', async () => {
    await gerar();
    const r = await new ConsultaDeEmbargosEmArquivo(destino).consultarPorCpf(CPF_FORMATADO_NA_BASE);
    expect(r.termos.map((t) => t.numero)).toEqual(['500-E']);
  });

  it('o arquivo de base não contém nome de pessoa', async () => {
    await gerar();
    expect(await readFile(destino, 'utf-8')).not.toMatch(/FICTICIA|EMPRESA/);
  });

  it('recarrega quando o arquivo muda e mantém a base antiga se o novo estiver corrompido', async () => {
    await gerar();
    const consulta = new ConsultaDeEmbargosEmArquivo(destino, {
      agora: () => new Date('2026-12-02T12:00:00Z'),
    });
    expect((await consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS)).dataDaBase).toBe('2026-11-27');

    await atualizarBaseDeEmbargos({
      origem: { arquivo: AMOSTRA },
      destino,
      dataDaBase: '2026-12-01',
      agora: () => new Date('2026-12-02T12:00:00Z'),
    });
    const futuro = new Date(Date.now() + 5000);
    await utimes(destino, futuro, futuro);
    expect(await consulta.recarregarSeMudou()).toBe('recarregada');
    expect((await consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS)).dataDaBase).toBe('2026-12-01');
    expect(await consulta.recarregarSeMudou()).toBe('inalterada');

    await writeFile(destino, '{ quebrado');
    const depois = new Date(Date.now() + 10000);
    await utimes(destino, depois, depois);
    await expect(consulta.recarregarSeMudou()).resolves.toBe('corrompida');
    expect((await consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS)).dataDaBase).toBe('2026-12-01');
  });

  describe('data da base inválida ou futura (revisão do PR #50)', () => {
    const escreverBase = (dataDaBase: unknown) =>
      writeFile(destino, JSON.stringify({ versao: 1, dataDaBase, geradaEm: '', termos: [] }));
    const agora = () => new Date('2026-11-28T12:00:00Z');

    it.each(['lixo', '', '27/11/2026', '2026-02-31', 20261127, null])(
      'base com dataDaBase %j é recusada na leitura (nunca "sem embargo")',
      async (data) => {
        await escreverBase(data);
        await expect(lerBase(destino)).rejects.toThrow(/dataDaBase|formato/);
      },
    );

    it.each(['lixo', '', '2099-01-01'])(
      'consulta com dataDaBase %j → 503 BASE_DE_EMBARGOS_INDISPONIVEL, com ou sem limite de idade',
      async (data) => {
        await escreverBase(data);
        for (const opcoes of [{ agora }, { agora, idadeMaximaDias: 30 }]) {
          const consulta = new ConsultaDeEmbargosEmArquivo(destino, opcoes);
          await expect(consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS)).rejects.toMatchObject({
            codigo: 'BASE_DE_EMBARGOS_INDISPONIVEL',
          });
        }
      },
    );

    it('base com data de amanhã (fuso) ainda vale; de depois de amanhã não', async () => {
      await escreverBase('2026-11-29');
      const consulta = new ConsultaDeEmbargosEmArquivo(destino, { agora, idadeMaximaDias: 30 });
      expect((await consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS)).termos).toEqual([]);
      await escreverBase('2026-11-30');
      const outra = new ConsultaDeEmbargosEmArquivo(destino, { agora, idadeMaximaDias: 30 });
      await expect(outra.consultarPorCpf(CPF_COM_DOIS_TERMOS)).rejects.toMatchObject({
        codigo: 'BASE_DE_EMBARGOS_INDISPONIVEL',
      });
    });

    it('gravarBase não escreve base com data inválida', async () => {
      await expect(
        gravarBase(destino, { versao: 1, dataDaBase: 'lixo', geradaEm: '', termos: [] }),
      ).rejects.toThrow(/dataDaBase/);
    });

    it('--data-da-base futura é recusada; a de hoje e a de amanhã passam', async () => {
      const opcoes = { origem: { arquivo: AMOSTRA }, destino, agora };
      await expect(
        atualizarBaseDeEmbargos({ ...opcoes, dataDaBase: '2099-01-01' }),
      ).rejects.toThrow(/futura/);
      await expect(
        atualizarBaseDeEmbargos({ ...opcoes, dataDaBase: '2026-11-30' }),
      ).rejects.toThrow(/futura/);
      expect(
        (await atualizarBaseDeEmbargos({ ...opcoes, dataDaBase: '2026-11-29' })).dataDaBase,
      ).toBe('2026-11-29');
    });

    it('data do relatório (ULTIMA_ATUALIZACAO_RELATORIO) futura no CSV é recusada, sem alterar a base', async () => {
      await gerar();
      const antes = await readFile(destino, 'utf-8');
      const arquivo = join(pasta, 'futuro.csv');
      await writeFile(
        arquivo,
        [
          'CPF_CNPJ_EMBARGADO;NUM_TAD;SER_TAD;DAT_EMBARGO;SIT_CANCELADO;DES_STATUS_FORMULARIO;SIT_DESEMBARGO;UF;MUNICIPIO;ULTIMA_ATUALIZACAO_RELATORIO',
          '11144477735;1;E;2026-11-01;N;;;MT;Poconé;2099-01-01 00:00:00',
        ].join('\n'),
      );
      await expect(
        atualizarBaseDeEmbargos({ origem: { arquivo }, destino, agora }),
      ).rejects.toThrow(/futura/);
      expect(await readFile(destino, 'utf-8')).toBe(antes);
    });

    it('Last-Modified futuro no download é recusado', async () => {
      const fetchFalso = (async () =>
        new Response(await readFile(AMOSTRA), {
          status: 200,
          headers: { 'last-modified': 'Fri, 01 Jan 2100 00:00:00 GMT' },
        })) as unknown as typeof fetch;
      await expect(
        atualizarBaseDeEmbargos({
          origem: { url: 'https://exemplo.invalid/x', fetch: fetchFalso },
          destino,
          agora,
        }),
      ).rejects.toThrow(/futura/);
    });

    it('a data do relatório só vale se vier no primeiro registro (a data limite é uma só)', async () => {
      const arquivo = join(pasta, 'tardia.csv');
      await writeFile(
        arquivo,
        [
          'CPF_CNPJ_EMBARGADO;NUM_TAD;SER_TAD;DAT_EMBARGO;SIT_CANCELADO;DES_STATUS_FORMULARIO;SIT_DESEMBARGO;UF;MUNICIPIO;ULTIMA_ATUALIZACAO_RELATORIO',
          '11144477735;1;E;2026-11-25;N;;;MT;Poconé;',
          '11144477735;2;E;2026-11-26;N;;;MT;Poconé;2026-11-20 00:00:00',
        ].join('\n'),
      );
      const mtime = new Date('2026-11-26T12:00:00Z');
      await utimes(arquivo, mtime, mtime);
      const r = await atualizarBaseDeEmbargos({ origem: { arquivo }, destino, agora });
      // Sem data no primeiro registro, vale a reserva (modificação do arquivo) para o limite e para a base.
      expect(r.dataDaBase).toBe('2026-11-26');
      const base = await lerBase(destino);
      expect(base.dataDaBase).toBe('2026-11-26');
      // Com o limite 2026-11-26, as duas datas de embargo ficam; com a data tardia (11-20) cairiam.
      expect(base.termos.map((t) => t.data)).toEqual(['2026-11-25', '2026-11-26']);
    });

    it('sem Last-Modified, a reserva do download é o relógio injetado, não o real', async () => {
      const fetchFalso = (async () =>
        new Response(await readFile(AMOSTRA), { status: 200 })) as unknown as typeof fetch;
      const r = await atualizarBaseDeEmbargos({
        origem: { url: 'https://exemplo.invalid/x', fetch: fetchFalso },
        destino,
        agora: () => new Date('2026-11-20T12:00:00Z'),
      });
      expect(r.dataDaBase).toBe('2026-11-20');
      expect((await lerBase(destino)).geradaEm).toBe('2026-11-20T12:00:00.000Z');
    });
  });

  describe('base de data futura no arquivo', () => {
    it('não substitui uma base boa em memória: recusada como "data-futura"', async () => {
      await gerar(); // 2026-11-27
      const agora = () => new Date('2026-11-28T12:00:00Z');
      const consulta = new ConsultaDeEmbargosEmArquivo(destino, { agora, idadeMaximaDias: 30 });
      expect((await consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS)).termos).toHaveLength(2);
      await writeFile(
        destino,
        JSON.stringify({ versao: 1, dataDaBase: '2099-01-01', geradaEm: '', termos: [] }),
      );
      const depois = new Date(Date.now() + 20000);
      await utimes(destino, depois, depois);
      expect(await consulta.recarregarSeMudou()).toBe('data-futura');
      const r = await consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS);
      expect(r.dataDaBase).toBe('2026-11-27');
      expect(r.termos).toHaveLength(2);
    });

    it('sem base anterior, a data futura deixa a base indisponível com mensagem própria', async () => {
      await writeFile(
        destino,
        JSON.stringify({ versao: 1, dataDaBase: '2099-01-01', geradaEm: '', termos: [] }),
      );
      const consulta = new ConsultaDeEmbargosEmArquivo(destino, {
        agora: () => new Date('2026-11-28T12:00:00Z'),
      });
      expect(await consulta.recarregarSeMudou()).toBe('data-futura');
      await expect(consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS)).rejects.toMatchObject({
        codigo: 'BASE_DE_EMBARGOS_INDISPONIVEL',
        message: expect.stringContaining('futuro'),
      });
    });
  });

  it('sem idadeMaximaDias informada, vale o limite padrão: base de 0000-01-01 não dá "sem embargo"', async () => {
    await writeFile(
      destino,
      JSON.stringify({ versao: 1, dataDaBase: '0000-01-01', geradaEm: '', termos: [] }),
    );
    const consulta = new ConsultaDeEmbargosEmArquivo(destino, {
      agora: () => new Date('2026-11-28T12:00:00Z'),
    });
    await expect(consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS)).rejects.toMatchObject({
      codigo: 'BASE_DE_EMBARGOS_DESATUALIZADA',
    });
  });

  describe('erro de leitura que não é "corrompida"', () => {
    it('caminho ilegível (aqui, uma pasta) vira "ilegivel" e a mensagem não diz corrompida', async () => {
      await mkdir(destino);
      const consulta = new ConsultaDeEmbargosEmArquivo(destino);
      expect(await consulta.recarregarSeMudou()).toBe('ilegivel');
      await expect(consulta.consultarPorCpf(CPF_COM_DOIS_TERMOS)).rejects.toMatchObject({
        codigo: 'BASE_DE_EMBARGOS_INDISPONIVEL',
        message: expect.stringMatching(/ler|permiss|ilegível/i),
      });
    });
  });

  const csvMinimo = (linhas: string[][]) =>
    [
      'CPF_CNPJ_EMBARGADO;NUM_TAD;SER_TAD;DAT_EMBARGO;SIT_CANCELADO;DES_STATUS_FORMULARIO;SIT_DESEMBARGO;UF;MUNICIPIO;ULTIMA_ATUALIZACAO_RELATORIO',
      ...linhas.map((l) => l.join(';')),
    ].join('\n');

  it('a data da base vem de ULTIMA_ATUALIZACAO_RELATORIO quando existe', async () => {
    const arquivo = join(pasta, 'a.csv');
    await writeFile(
      arquivo,
      csvMinimo([
        [
          '11144477735',
          '1',
          'E',
          '2026-11-01 10:00:00',
          'N',
          '',
          '',
          'MT',
          'Poconé',
          '2026-11-20 00:50:45',
        ],
      ]),
    );
    const r = await atualizarBaseDeEmbargos({ origem: { arquivo }, destino });
    expect(r.dataDaBase).toBe('2026-11-20');
  });

  it('--data-da-base explícita vence, mas é validada', async () => {
    const arquivo = join(pasta, 'a.csv');
    await writeFile(
      arquivo,
      csvMinimo([
        ['11144477735', '1', 'E', '2026-11-01', 'N', '', '', 'MT', 'Poconé', '2026-11-20 00:50:45'],
      ]),
    );
    expect(
      (await atualizarBaseDeEmbargos({ origem: { arquivo }, destino, dataDaBase: '2026-11-25' }))
        .dataDaBase,
    ).toBe('2026-11-25');
    for (const ruim of ['27/11/2026', '2026-02-31', 'ontem']) {
      await expect(
        atualizarBaseDeEmbargos({ origem: { arquivo }, destino, dataDaBase: ruim }),
      ).rejects.toThrow(/Data da base inválida/);
    }
  });

  it('pares documento+termo repetidos entram uma vez só', async () => {
    const linha = ['11144477735', '1', 'E', '2026-11-01', 'N', '', '', 'MT', 'Poconé', ''];
    const termos = await indexarTermos(
      registrosCsv(
        pedacos(
          csvMinimo([linha, linha, ['11144477735', '2', 'E', '', 'N', '', '', '', '', '']]),
          50,
        ),
      ),
      '2026-11-27',
    );
    expect(termos.map((t) => t.numero)).toEqual(['1-E', '2-E']);
  });

  it('baixa pela URL com fetch injetado, usa Last-Modified como data da base e grava de forma atômica', async () => {
    const csv = await readFile(AMOSTRA);
    const chamadas: string[] = [];
    const fetchFalso = (async (url: string) => {
      chamadas.push(url);
      return new Response(csv, {
        status: 200,
        headers: { 'last-modified': 'Fri, 27 Nov 2026 03:52:54 GMT' },
      });
    }) as unknown as typeof fetch;
    const r = await atualizarBaseDeEmbargos({
      origem: { url: 'https://exemplo.invalid/termo.csv', fetch: fetchFalso },
      destino,
    });
    expect(chamadas).toEqual(['https://exemplo.invalid/termo.csv']);
    expect(r).toEqual({ dataDaBase: '2026-11-27', termos: 4 });
    expect((await lerBase(destino)).dataDaBase).toBe('2026-11-27');
    expect((await stat(destino)).isFile()).toBe(true);
  });

  it('download com erro HTTP não toca na base existente', async () => {
    await gerar();
    const antes = await readFile(destino, 'utf-8');
    const fetchFalso = (async () => new Response('x', { status: 503 })) as unknown as typeof fetch;
    await expect(
      atualizarBaseDeEmbargos({
        origem: { url: 'https://exemplo.invalid/x', fetch: fetchFalso },
        destino,
      }),
    ).rejects.toThrow(/503/);
    expect(await readFile(destino, 'utf-8')).toBe(antes);
  });
});
