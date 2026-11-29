import {
  CifradorDeSenhaFalso,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  RepositorioDeInstituicoesEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  SessoesEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from '@produdoc/aplicacao/testes';
import {
  ErroSchema,
  FichaAposAtualizarDocumentoSchema,
  FichaDetalheSchema,
  ListaDeInstituicoesSchema,
  MinhaInstituicaoSchema,
} from '@produdoc/contratos';
import { FichaFamilia, Instituicao } from '@produdoc/dominio';
import type { InjectOptions } from 'fastify';
import { describe, expect, it } from 'vitest';
import { montarApp } from '../src/composicao';
import { carregarLoginsDeDemonstracao, SENHA_DE_DEMONSTRACAO } from '../src/dados-ficticios';

const EMAILS = {
  tecnica: 'tecnica@cooperativa-exemplo.org',
  gestora: 'gestora@cooperativa-exemplo.org',
  empaer: 'tecnico@empaer-exemplo.org',
} as const;
type Quem = keyof typeof EMAILS;

const AGORA = new Date('2026-11-29T12:00:00Z');
const SEGREDO = 'segredo-de-teste';
const TELEFONE = '5565999990077';

const cadastro = {
  nome: 'Cooperativa Exemplo',
  tipo: 'cooperativa-de-credito',
  municipios: ['pocone', 'Cáceres'],
  apelidos: ['a cooperativa'],
  intermediarios: [
    { nome: 'Técnica Exemplo', apelidos: ['dona Exemplo'], usuarioId: 'tecnico-exemplo' },
  ],
};

/** Lead do WhatsApp na caixa, com aceite, já com a instituição ou na fila geral. */
const lead = (instituicaoId?: string) => {
  const f = FichaFamilia.criar({
    id: 'lead-1',
    nomeResponsavel: 'Maria Exemplo',
    telefone: TELEFONE,
    municipio: '',
    uf: 'MT',
    origem: 'whatsapp',
    agora: AGORA,
  });
  f.registrarConsentimento({ aceito: true, em: AGORA, versao: 'v', canal: 'whatsapp' });
  f.mudarEtapa('em-validacao', 'sistema', AGORA);
  f.mudarEtapa('novo-lead', 'sistema', AGORA);
  if (instituicaoId) f.rotear({ instituicaoId }, 'municipio', AGORA);
  return FichaFamilia.restaurar({
    ...f.foto(),
    nomeInformado: true,
    identificacaoConfirmada: true,
  });
};

async function montar(inicial?: FichaFamilia) {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const instituicoes = new RepositorioDeInstituicoesEmMemoria();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  const cifrador = new CifradorDeSenhaFalso();
  const mensageiro = new MensageiroEspiao();
  await carregarLoginsDeDemonstracao(usuarios, cifrador);
  if (inicial) await repositorio.salvar(inicial);
  const montado = montarApp({
    repositorio,
    instituicoes,
    usuarios,
    cifrador,
    trilha: new TrilhaDeAuditoriaEmMemoria(),
    sessoes: new SessoesEmMemoria(),
    mensageiro,
    ids: new GeradorDeIdSequencial(),
    relogio: new RelogioFixo(AGORA),
    segredoDoWebhookWhatsApp: SEGREDO,
    log: false,
  });
  const { app } = montado;
  const tokens = new Map<Quem, string>();
  const pedir = async (opcoes: InjectOptions, quem: Quem = 'tecnica') => {
    if (!tokens.has(quem)) {
      const r = await app.inject({
        method: 'POST',
        url: '/sessoes',
        payload: { email: EMAILS[quem], senha: SENHA_DE_DEMONSTRACAO },
      });
      tokens.set(quem, (r.json() as { token: string }).token);
    }
    return app.inject({ ...opcoes, headers: { authorization: `Bearer ${tokens.get(quem)!}` } });
  };
  const entregar = async (message: Record<string, unknown>, id: string) => {
    const r = await app.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      headers: { 'x-webhook-secret': SEGREDO },
      payload: {
        event: 'messages.upsert',
        instance: 'produdoc',
        data: { key: { remoteJid: `${TELEFONE}@s.whatsapp.net`, fromMe: false, id }, message },
      },
    });
    await montado.webhookOcioso();
    return r;
  };
  return { app, pedir, entregar, repositorio, instituicoes, mensageiro };
}

const codigo = (r: { json: () => unknown }) => ErroSchema.parse(r.json()).codigo;

describe('cadastro da instituição (#27)', () => {
  it('o administrador cadastra; o código de convite e a mensagem do QR saem no contrato', async () => {
    const { pedir } = await montar();
    const r = await pedir(
      { method: 'PUT', url: '/instituicoes/minha', payload: cadastro },
      'gestora',
    );
    expect(r.statusCode).toBe(200);
    const minha = MinhaInstituicaoSchema.parse(r.json());
    expect(minha).toMatchObject({
      id: 'cooperativa-exemplo',
      municipios: ['Poconé', 'Cáceres'],
      codigoDeConvite: expect.stringMatching(/^PD-[A-Z0-9]{4,10}$/) as string,
    });
    expect(minha.mensagemDeConvite).toContain(minha.codigoDeConvite);

    const deNovo = await pedir({ url: '/instituicoes/minha' });
    expect(MinhaInstituicaoSchema.parse(deNovo.json()).codigoDeConvite).toBe(minha.codigoDeConvite);
    const lista = ListaDeInstituicoesSchema.parse(
      (await pedir({ url: '/instituicoes' }, 'empaer')).json(),
    );
    expect(lista.itens).toEqual([
      {
        id: 'cooperativa-exemplo',
        nome: 'Cooperativa Exemplo',
        tipo: 'cooperativa-de-credito',
        municipios: ['Poconé', 'Cáceres'],
      },
    ]);
    expect(JSON.stringify(lista)).not.toContain(minha.codigoDeConvite);
  });

  it('só o administrador cadastra; sem cadastro, 404', async () => {
    const { pedir } = await montar();
    const r = await pedir({ method: 'PUT', url: '/instituicoes/minha', payload: cadastro });
    expect(r.statusCode).toBe(403);
    const semCadastro = await pedir({ url: '/instituicoes/minha' }, 'empaer');
    expect(semCadastro.statusCode).toBe(404);
    expect(codigo(semCadastro)).toBe('INSTITUICAO_NAO_CADASTRADA');
  });

  it('recusa município fora de MT, login de outra instituição e entrada fora do contrato', async () => {
    const { pedir } = await montar();
    const enviar = (payload: object) =>
      pedir({ method: 'PUT', url: '/instituicoes/minha', payload }, 'gestora');
    const fora = await enviar({ ...cadastro, municipios: ['Goiânia'] });
    expect([fora.statusCode, codigo(fora)]).toEqual([422, 'MUNICIPIO_INVALIDO']);
    const deFora = await enviar({
      ...cadastro,
      intermediarios: [{ nome: 'Outro', usuarioId: 'tecnico-exemplo-2' }],
    });
    expect([deFora.statusCode, codigo(deFora)]).toEqual([422, 'INTERMEDIARIO_INVALIDO']);
    const tipo = await enviar({ ...cadastro, tipo: 'clube' });
    expect([tipo.statusCode, codigo(tipo)]).toEqual([422, 'ENTRADA_INVALIDA']);
    expect((await enviar({ nome: 'Só o nome', tipo: 'ong', municipios: [] })).statusCode).toBe(200);
  });

  it('exige sessão', async () => {
    const { app } = await montar();
    expect((await app.inject({ url: '/instituicoes' })).statusCode).toBe(401);
  });
});

describe('reencaminhar o lead (#27)', () => {
  const empaer = () =>
    Instituicao.criar(
      'empaer-exemplo',
      {
        nome: 'Empaer Exemplo',
        tipo: 'ater',
        municipios: ['Poconé'],
        apelidos: [],
        intermediarios: [],
      },
      'PD-EMPA01',
      AGORA,
    );

  it('passa o lead a outra instituição, com motivo na linha do tempo e aviso à família', async () => {
    const { pedir, instituicoes, mensageiro } = await montar(lead('cooperativa-exemplo'));
    await instituicoes.salvar(empaer());
    const r = await pedir({
      method: 'POST',
      url: '/leads/lead-1/reencaminhar',
      payload: { instituicaoId: 'empaer-exemplo', observacao: 'Atende a comunidade dela' },
    });
    expect(r.statusCode).toBe(200);
    const ficha = FichaAposAtualizarDocumentoSchema.parse(r.json());
    expect(ficha.avisoNaoEnviado).toBe(false);
    expect(ficha.instituicaoId).toBe('empaer-exemplo');
    expect(ficha.eventos).toContainEqual(
      expect.objectContaining({ tipo: 'ficha-atribuida', motivo: 'reencaminhado' }),
    );
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/^Seu cadastro foi para Empaer Exemplo, em/);

    // Quem passou adiante deixa de ver; a Empaer passa a ver.
    expect((await pedir({ url: '/fichas/lead-1' })).statusCode).toBe(404);
    const daEmpaer = await pedir({ url: '/fichas/lead-1' }, 'empaer');
    expect(FichaDetalheSchema.parse(daEmpaer.json()).instituicaoId).toBe('empaer-exemplo');
  });

  it('destino não cadastrado: 404; lead da fila geral: 403', async () => {
    const semDestino = await montar(lead('cooperativa-exemplo'));
    const r = await semDestino.pedir({
      method: 'POST',
      url: '/leads/lead-1/reencaminhar',
      payload: { instituicaoId: 'nao-existe' },
    });
    expect([r.statusCode, codigo(r)]).toEqual([404, 'INSTITUICAO_NAO_CADASTRADA']);

    const geral = await montar(lead());
    await geral.instituicoes.salvar(empaer());
    const g = await geral.pedir({
      method: 'POST',
      url: '/leads/lead-1/reencaminhar',
      payload: { instituicaoId: 'empaer-exemplo' },
    });
    expect([g.statusCode, codigo(g)]).toEqual([403, 'ACESSO_NEGADO']);
  });
});

describe('webhook: localização do WhatsApp (#27)', () => {
  it('a coordenada vira o município da ficha e o lead da fila geral vai para quem atende lá', async () => {
    const m = await montar(lead());
    await m.pedir({ method: 'PUT', url: '/instituicoes/minha', payload: cadastro }, 'gestora');
    // Centro de Cáceres.
    const r = await m.entregar(
      { locationMessage: { degreesLatitude: -16.0764, degreesLongitude: -57.6818 } },
      'LOC1',
    );
    expect(r.statusCode).toBe(200);
    const ficha = (await m.repositorio.buscarPorId('lead-1'))!;
    expect(ficha.municipio).toBe('Cáceres');
    expect(ficha.localizacao).toMatchObject({ latitude: -16.0764, longitude: -57.6818 });
    expect(ficha.instituicaoId).toBe('cooperativa-exemplo');

    // A coordenada não sai na API.
    const detalhe = await m.pedir({ url: '/fichas/lead-1' });
    expect(detalhe.body).not.toContain('-16.0764');
    expect(detalhe.body).toContain('[localização enviada: Cáceres, aproximado]');
    const leads = await m.pedir({ url: '/leads' });
    expect(leads.body).not.toContain('-16.0764');
  });

  it('o código do QR no texto leva o lead à instituição do convite', async () => {
    const m = await montar(lead());
    const minha = MinhaInstituicaoSchema.parse(
      (
        await m.pedir(
          { method: 'PUT', url: '/instituicoes/minha', payload: { ...cadastro, municipios: [] } },
          'gestora',
        )
      ).json(),
    );
    await m.entregar({ conversation: minha.mensagemDeConvite }, 'QR1');
    const ficha = (await m.repositorio.buscarPorId('lead-1'))!;
    expect(ficha.instituicaoId).toBe('cooperativa-exemplo');
    expect(ficha.eventos).toContainEqual(expect.objectContaining({ motivo: 'convite' }));
  });
});
