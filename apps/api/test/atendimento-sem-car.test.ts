import {
  CifradorDeSenhaFalso,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  RepositorioDeRequisitosEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  SessoesEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from '@produdoc/aplicacao/testes';
import { CarregarCatalogoInicial } from '@produdoc/aplicacao';
import { FichaDetalheSchema, SessaoSchema } from '@produdoc/contratos';
import { describe, expect, it } from 'vitest';
import { montarApp } from '../src/composicao';
import {
  carregarDadosFicticios,
  carregarLoginsDeDemonstracao,
  SENHA_DE_DEMONSTRACAO,
} from '../src/dados-ficticios';

describe('atendimento sem CAR na ficha (#96)', () => {
  it('o painel recebe o relato e as pendências no formato do contrato', async () => {
    const repositorio = new RepositorioDeFichasEmMemoria();
    const requisitos = new RepositorioDeRequisitosEmMemoria();
    const usuarios = new RepositorioDeUsuariosEmMemoria();
    const cifrador = new CifradorDeSenhaFalso();
    const agora = new Date('2026-11-29T12:00:00Z');
    await new CarregarCatalogoInicial(requisitos, new RelogioFixo(agora)).executar();
    await carregarDadosFicticios(repositorio, requisitos, agora);
    await carregarLoginsDeDemonstracao(usuarios, cifrador);
    const { app } = montarApp({
      repositorio,
      requisitos,
      usuarios,
      cifrador,
      mensageiro: new MensageiroEspiao(),
      trilha: new TrilhaDeAuditoriaEmMemoria(),
      sessoes: new SessoesEmMemoria(),
      ids: new GeradorDeIdSequencial(),
      relogio: new RelogioFixo(agora),
      log: false,
    });
    const ficha = (await repositorio.buscarPorId('demo-1'))!;
    ficha.iniciarAtendimentoSemCar(true, agora);
    ficha.atualizarAtendimentoSemCar(
      { etapa: 'concluido', mapa: 'nao-tem', planoConfirmadoEm: agora, perguntouSePausa: false },
      agora,
    );
    await repositorio.salvar(ficha);

    const login = await app.inject({
      method: 'POST',
      url: '/sessoes',
      payload: { email: 'tecnica@cooperativa-exemplo.org', senha: SENHA_DE_DEMONSTRACAO },
    });
    const { token } = SessaoSchema.parse(login.json());
    const resposta = await app.inject({
      method: 'GET',
      url: '/fichas/demo-1',
      headers: { authorization: `Bearer ${token}` },
    });

    expect(resposta.statusCode).toBe(200);
    expect(FichaDetalheSchema.parse(resposta.json()).atendimentoSemCar).toMatchObject({
      etapa: 'concluido',
      planoConfirmadoEm: agora.toISOString(),
      pendencias: ['mapa'],
    });
    expect(resposta.json().atendimentoSemCar).not.toHaveProperty('perguntouSePausa');
  });
});
