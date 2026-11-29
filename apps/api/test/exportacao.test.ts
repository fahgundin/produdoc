import { CarregarCatalogoInicial, FORMATOS_DE_EXPORTACAO } from '@produdoc/aplicacao';
import {
  CifradorDeSenhaFalso,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  RepositorioDeRequisitosEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  SessoesEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from '@produdoc/aplicacao/testes';
import {
  COLUNAS_DO_CSV_DA_FICHA,
  ErroSchema,
  FormatoDeExportacaoSchema,
  SessaoSchema,
  TIPO_DE_CONTEUDO_DA_EXPORTACAO,
} from '@produdoc/contratos';
import type { InjectOptions } from 'fastify';
import { describe, expect, it } from 'vitest';
import { montarApp } from '../src/composicao';
import {
  carregarDadosFicticios,
  carregarLoginsDeDemonstracao,
  SENHA_DE_DEMONSTRACAO,
} from '../src/dados-ficticios';
import { semEspacos, textoDoPdf } from './texto-do-pdf';

/** `demo-1` é da cooperativa: área, atividades e membros em rascunho, tipo de posse conferido. */
const montar = async () => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const requisitos = new RepositorioDeRequisitosEmMemoria();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  const trilha = new TrilhaDeAuditoriaEmMemoria();
  const cifrador = new CifradorDeSenhaFalso();
  const agora = new Date('2026-11-28T12:00:00Z');
  await new CarregarCatalogoInicial(requisitos, new RelogioFixo(agora)).executar();
  await carregarDadosFicticios(repositorio, requisitos, agora);
  await carregarLoginsDeDemonstracao(usuarios, cifrador);
  const ficha = (await repositorio.buscarPorId('demo-1'))!;
  ficha.registrarDado('comunidade', 'Comunidade em rascunho', 'audio', agora, {
    evidenciaDeAudio: { transcricao: 'transcrição secreta', referencia: 'audio-secreto.ogg' },
  });
  await repositorio.salvar(ficha);
  const { app } = montarApp({
    repositorio,
    requisitos,
    usuarios,
    cifrador,
    trilha,
    sessoes: new SessoesEmMemoria(),
    relogio: new RelogioFixo(agora),
    log: false,
  });
  const pedir = async (opcoes: InjectOptions, email = 'tecnica@cooperativa-exemplo.org') => {
    const sessao = await app.inject({
      method: 'POST',
      url: '/sessoes',
      payload: { email, senha: SENHA_DE_DEMONSTRACAO },
    });
    const { token } = SessaoSchema.parse(sessao.json());
    return app.inject({ ...opcoes, headers: { authorization: `Bearer ${token}` } });
  };
  return { app, pedir, trilha };
};

const url = (formato: string, id = 'demo-1') => `/fichas/${id}/exportacao?formato=${formato}`;

describe('GET /fichas/{id}/exportacao', () => {
  it('os formatos do contrato são os da aplicação', () => {
    expect(FormatoDeExportacaoSchema.options).toEqual([...FORMATOS_DE_EXPORTACAO]);
  });

  it.each(FormatoDeExportacaoSchema.options)(
    '%s: anexo sem cache, com o tipo do contrato e nome sem dado pessoal',
    async (formato) => {
      const { pedir } = await montar();
      const r = await pedir({ url: url(formato) });
      expect(r.statusCode).toBe(200);
      expect(r.headers['content-type']).toBe(TIPO_DE_CONTEUDO_DA_EXPORTACAO[formato]);
      expect(r.headers['cache-control']).toBe('private, no-store');
      expect(r.headers['content-disposition']).toBe(
        `attachment; filename="ficha-cadastral-demo-1-2026-11-28.${formato}"`,
      );
    },
  );

  it('CSV: colunas do contrato, só dados conferidos e CPF mascarado', async () => {
    const { pedir } = await montar();
    const texto = (await pedir({ url: url('csv') })).rawPayload.toString('utf8');
    expect(texto.split('\r\n')[0]).toBe(
      `\uFEFF${COLUNAS_DO_CSV_DA_FICHA.map((c) => `"${c}"`).join(';')}`,
    );
    expect(texto).toContain('"Maria das Dores Exemplo"');
    expect(texto).toContain('"Tipo de posse";"Própria";"Conferido pelo intermediário"');
    expect(texto).toContain('"Área (ha)";"";"Pendente"');
    expect(texto).toContain('"Membros da família";"";"Pendente"');
    expect(texto).toContain('***.982.247-**');
    for (const proibido of ['rascunho', 'secret', 'João Exemplo', 'leite', '52998224725']) {
      expect(texto).not.toContain(proibido);
    }
  });

  it('PDF: identificação, checklist e data, sem o que não foi conferido', async () => {
    const { pedir } = await montar();
    const texto = textoDoPdf((await pedir({ url: url('pdf') })).rawPayload);
    for (const esperado of [
      'Maria das Dores Exemplo',
      'Comprovante da terra: Enviado, a conferir',
      'Área (ha): Pendente',
      'Exportada em 28/11/2026 às 08:00',
    ]) {
      expect(texto).toContain(semEspacos(esperado));
    }
    for (const proibido of ['rascunho', 'secret', 'JoãoExemplo', 'leite', '52998224725']) {
      expect(texto).not.toContain(proibido);
    }
  });

  it('entra na trilha de acesso como leitura da ficha', async () => {
    const { pedir, trilha } = await montar();
    await pedir({ url: url('pdf') });
    expect(trilha.registros.map((r) => [r.fichaId, r.usuarioId, r.acao])).toEqual([
      ['demo-1', 'tecnico-exemplo', 'visualizou'],
    ]);
  });

  it('ficha de outra instituição → 404, sem arquivo e sem trilha', async () => {
    const { pedir, trilha } = await montar();
    const r = await pedir({ url: url('csv') }, 'tecnico@empaer-exemplo.org');
    expect(r.statusCode).toBe(404);
    expect(ErroSchema.parse(r.json()).codigo).toBe('FICHA_NAO_ENCONTRADA');
    expect(r.headers['content-disposition']).toBeUndefined();
    expect(trilha.registros).toEqual([]);
  });

  it('lead da fila geral pode ser exportado, como pode ser consultado', async () => {
    const { pedir } = await montar();
    const r = await pedir({ url: url('csv', 'demo-3') }, 'tecnico@empaer-exemplo.org');
    expect(r.statusCode).toBe(200);
  });

  it.each(['/fichas/demo-1/exportacao', url('xlsx')])(
    '%s → 422 ENTRADA_INVALIDA',
    async (caminho) => {
      const { pedir, trilha } = await montar();
      const r = await pedir({ url: caminho });
      expect(r.statusCode).toBe(422);
      expect(ErroSchema.parse(r.json()).codigo).toBe('ENTRADA_INVALIDA');
      expect(trilha.registros).toEqual([]);
    },
  );

  it('sem sessão → 401', async () => {
    const { app } = await montar();
    const r = await app.inject({ url: url('pdf') });
    expect(r.statusCode).toBe(401);
    expect(ErroSchema.parse(r.json()).codigo).toBe('SESSAO_INVALIDA');
  });
});
