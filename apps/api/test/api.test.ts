import {
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
} from '@produdoc/aplicacao/testes';
import {
  AtividadeProdutivaSchema,
  ConfirmacaoSchema,
  EtapaSchema,
  ErroSchema,
  FichaDetalheSchema,
  ListaDeFichasSchema,
  NomeDoCampoSchema,
  OrigemDoDadoSchema,
  ParentescoSchema,
  SituacaoDeDocumentoSchema,
  TipoDeDocumentoSchema,
  TipoDePosseSchema,
} from '@produdoc/contratos';
import {
  ATIVIDADES_PRODUTIVAS,
  CONFIRMACOES,
  ETAPAS,
  NOMES_DOS_CAMPOS,
  ORIGENS_DO_DADO,
  PARENTESCOS,
  SITUACOES_DE_DOCUMENTO,
  TIPOS_DE_DOCUMENTO,
  TIPOS_DE_POSSE,
} from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { montarApp } from '../src/composicao';
import { carregarDadosFicticios } from '../src/dados-ficticios';

/**
 * Testes de contrato: toda resposta da API é validada contra o schema publicado em @produdoc/contratos.
 * Se a API sair do contrato, estes testes quebram.
 */
const montar = async () => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  await carregarDadosFicticios(repositorio, new Date('2026-11-28T12:00:00Z'));
  const { app } = montarApp({
    repositorio,
    mensageiro,
    ids: new GeradorDeIdSequencial(),
    relogio: new RelogioFixo(),
    tokenDeVerificacaoWhatsApp: 'segredo',
    log: false,
  });
  return { app, mensageiro };
};

describe('contrato × domínio', () => {
  it('enums do contrato estão em sincronia com o domínio', () => {
    expect(TipoDeDocumentoSchema.options).toEqual([...TIPOS_DE_DOCUMENTO]);
    expect(SituacaoDeDocumentoSchema.options).toEqual([...SITUACOES_DE_DOCUMENTO]);
    expect(OrigemDoDadoSchema.options).toEqual([...ORIGENS_DO_DADO]);
    expect(ConfirmacaoSchema.options).toEqual([...CONFIRMACOES]);
    expect(TipoDePosseSchema.options).toEqual([...TIPOS_DE_POSSE]);
    expect(AtividadeProdutivaSchema.options).toEqual([...ATIVIDADES_PRODUTIVAS]);
    expect(ParentescoSchema.options).toEqual([...PARENTESCOS]);
    expect(NomeDoCampoSchema.options).toEqual([...NOMES_DOS_CAMPOS]);
    expect(EtapaSchema.options).toEqual([...ETAPAS]);
  });
});

describe('API do painel', () => {
  it('GET /fichas devolve a fila no contrato, com irregular primeiro', async () => {
    const { app } = await montar();
    const r = await app.inject({ method: 'GET', url: '/fichas?uf=MT' });
    expect(r.statusCode).toBe(200);
    const corpo = ListaDeFichasSchema.parse(r.json());
    expect(corpo.itens[0]?.id).toBe('demo-3');
  });

  it('POST /fichas cria (201) e não expõe CPF sem máscara', async () => {
    const { app } = await montar();
    const r = await app.inject({
      method: 'POST',
      url: '/fichas',
      payload: {
        nomeResponsavel: 'Nova Família',
        telefone: '65999990099',
        cpf: '52998224725',
        municipio: 'Cáceres',
        uf: 'MT',
      },
    });
    expect(r.statusCode).toBe(201);
    const ficha = FichaDetalheSchema.parse(r.json());
    expect(ficha.cpfMascarado).toBe('***.982.247-**');
    expect(r.body).not.toContain('52998224725');
  });

  it.each([
    [{ telefone: '65999990001' }, 409, 'TELEFONE_JA_CADASTRADO'],
    [{ telefone: '123' }, 422, 'TELEFONE_INVALIDO'],
    [{ uf: 'MTX' }, 422, 'ENTRADA_INVALIDA'],
  ])('POST /fichas com %o → %i', async (extra, status, codigo) => {
    const { app } = await montar();
    const r = await app.inject({
      method: 'POST',
      url: '/fichas',
      payload: {
        nomeResponsavel: 'X Y',
        telefone: '65999990098',
        municipio: 'Cáceres',
        uf: 'MT',
        ...extra,
      },
    });
    expect(r.statusCode).toBe(status);
    expect(ErroSchema.parse(r.json()).codigo).toBe(codigo);
  });

  it('GET /fichas/:id inexistente → 404 no contrato de erro', async () => {
    const { app } = await montar();
    const r = await app.inject({ method: 'GET', url: '/fichas/nao-existe' });
    expect(r.statusCode).toBe(404);
    expect(ErroSchema.parse(r.json()).codigo).toBe('FICHA_NAO_ENCONTRADA');
  });

  it('PUT documento atualiza a ficha e avisa o agricultor', async () => {
    const { app, mensageiro } = await montar();
    const r = await app.inject({
      method: 'PUT',
      url: '/fichas/demo-2/documentos/identidade',
      payload: { situacao: 'conferido' },
    });
    expect(r.statusCode).toBe(200);
    expect(FichaDetalheSchema.parse(r.json()).proximoPasso?.tipo).toBe('comprovante-residencia');
    expect(mensageiro.enviadas).toHaveLength(1);
  });
});

describe('dados cadastrais', () => {
  it('GET /fichas/:id traz os dados com origem e confirmação, sem CPF de membro aberto', async () => {
    const { app } = await montar();
    const r = await app.inject({ method: 'GET', url: '/fichas/demo-1' });
    const ficha = FichaDetalheSchema.parse(r.json());
    expect(ficha.dadosCadastrais.areaHectares).toMatchObject({
      valor: 18,
      origem: 'audio',
      confirmacao: 'rascunho',
    });
    expect(ficha.dadosCadastrais.tipoDePosse?.confirmacao).toBe('confirmado-pelo-intermediario');
    expect(ficha.dadosCadastrais.membros?.valor[0]?.cpfMascarado).toBe('***.982.247-**');
    expect(r.body).not.toContain('52998224725');
  });

  it('PUT /fichas/:id/dados/:campo grava como intermediário e guarda o valor anterior', async () => {
    const { app } = await montar();
    const r = await app.inject({
      method: 'PUT',
      url: '/fichas/demo-1/dados/areaHectares',
      payload: { valor: 20 },
    });
    expect(r.statusCode).toBe(200);
    const area = FichaDetalheSchema.parse(r.json()).dadosCadastrais.areaHectares;
    expect(area).toMatchObject({
      valor: 20,
      origem: 'intermediario',
      confirmacao: 'confirmado-pelo-intermediario',
    });
    expect(area?.historico[0]).toMatchObject({ valor: 18, origem: 'audio' });
  });

  it.each([
    ['areaHectares', { valor: 'grande' }, 'ENTRADA_INVALIDA'],
    ['tipoDePosse', { valor: 'grilada' }, 'ENTRADA_INVALIDA'],
    ['membros', { valor: [{ nome: 'Ana', parentesco: 'conjuge', cpf: '111' }] }, 'CPF_INVALIDO'],
  ])('PUT dados/%s com %o → 422 %s', async (campo, payload, codigo) => {
    const { app } = await montar();
    const r = await app.inject({ method: 'PUT', url: `/fichas/demo-1/dados/${campo}`, payload });
    expect(r.statusCode).toBe(422);
    expect(ErroSchema.parse(r.json()).codigo).toBe(codigo);
  });

  it('PUT em campo desconhecido → 422', async () => {
    const { app } = await montar();
    const r = await app.inject({
      method: 'PUT',
      url: '/fichas/demo-1/dados/senha',
      payload: { valor: 'x' },
    });
    expect(r.statusCode).toBe(422);
  });

  it('POST confirmacao confere dado que veio do áudio; campo vazio → 422', async () => {
    const { app } = await montar();
    const ok = await app.inject({
      method: 'POST',
      url: '/fichas/demo-1/dados/areaHectares/confirmacao',
    });
    expect(FichaDetalheSchema.parse(ok.json()).dadosCadastrais.areaHectares?.confirmacao).toBe(
      'confirmado-pelo-intermediario',
    );
    const vazio = await app.inject({
      method: 'POST',
      url: '/fichas/demo-1/dados/rendaAnualEstimada/confirmacao',
    });
    expect(vazio.statusCode).toBe(422);
    expect(ErroSchema.parse(vazio.json()).codigo).toBe('CAMPO_VAZIO');
  });
});

describe('acompanhamento do cadastro', () => {
  it('fila filtra por etapa e por instituição e traz etapa e atribuição no resumo', async () => {
    const { app } = await montar();
    const leads = ListaDeFichasSchema.parse(
      (await app.inject({ url: '/fichas?etapa=novo-lead' })).json(),
    );
    expect(leads.itens.map((f) => f.id)).toEqual(['demo-3']);
    expect(leads.itens[0]).toMatchObject({
      etapa: 'novo-lead',
      instituicaoId: null,
      intermediarioId: null,
    });
    const coop = ListaDeFichasSchema.parse(
      (await app.inject({ url: '/fichas?instituicaoId=cooperativa-exemplo' })).json(),
    );
    expect(coop.itens.map((f) => f.id)).toEqual(['demo-1']);
  });

  it('PUT etapa move a ficha e registra o evento na linha do tempo', async () => {
    const { app } = await montar();
    const r = await app.inject({
      method: 'PUT',
      url: '/fichas/demo-3/etapa',
      payload: { etapa: 'em-conferencia', autor: 'tecnico-exemplo', observacao: 'Vou visitar' },
    });
    expect(r.statusCode).toBe(200);
    const ficha = FichaDetalheSchema.parse(r.json());
    expect(ficha.etapa).toBe('em-conferencia');
    expect(ficha.eventos.at(-1)).toMatchObject({
      tipo: 'etapa-alterada',
      de: 'novo-lead',
      observacao: 'Vou visitar',
    });
  });

  it.each([
    [{ etapa: 'pronto-para-proposta', autor: 't' }, 'TRANSICAO_INVALIDA'],
    [{ etapa: 'encerrado', autor: 't' }, 'MOTIVO_OBRIGATORIO'],
    [{ etapa: 'aprovado', autor: 't' }, 'ENTRADA_INVALIDA'],
    [{ etapa: 'encerrado' }, 'ENTRADA_INVALIDA'],
  ])('PUT etapa %o → 422 %s', async (payload, codigo) => {
    const { app } = await montar();
    const r = await app.inject({ method: 'PUT', url: '/fichas/demo-3/etapa', payload });
    expect(r.statusCode).toBe(422);
    expect(ErroSchema.parse(r.json()).codigo).toBe(codigo);
  });

  it('pronto para proposta com documento pendente → PENDENCIAS_ABERTAS', async () => {
    const { app } = await montar();
    const r = await app.inject({
      method: 'PUT',
      url: '/fichas/demo-1/etapa',
      payload: { etapa: 'pronto-para-proposta', autor: 'tecnico-exemplo' },
    });
    expect(ErroSchema.parse(r.json()).codigo).toBe('PENDENCIAS_ABERTAS');
  });

  it('PUT atribuicao atribui e responde 404 para ficha inexistente', async () => {
    const { app } = await montar();
    const r = await app.inject({
      method: 'PUT',
      url: '/fichas/demo-3/atribuicao',
      payload: {
        instituicaoId: 'cooperativa-exemplo',
        intermediarioId: 'tecnico-exemplo',
        autor: 'sistema',
      },
    });
    expect(FichaDetalheSchema.parse(r.json())).toMatchObject({
      instituicaoId: 'cooperativa-exemplo',
      intermediarioId: 'tecnico-exemplo',
    });
    const nada = await app.inject({
      method: 'PUT',
      url: '/fichas/nada/atribuicao',
      payload: { instituicaoId: 'c', autor: 's' },
    });
    expect(nada.statusCode).toBe(404);
  });
});

describe('webhook do WhatsApp', () => {
  it('verificação: devolve o challenge só com o token certo', async () => {
    const { app } = await montar();
    const ok = await app.inject({
      method: 'GET',
      url: '/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=segredo&hub.challenge=abc',
    });
    expect(ok.body).toBe('abc');
    const negado = await app.inject({
      method: 'GET',
      url: '/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=abc',
    });
    expect(negado.statusCode).toBe(403);
  });

  it('mensagem de número novo cria ficha e responde; payload fora do contrato não derruba', async () => {
    const { app, mensageiro } = await montar();
    const r = await app.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      payload: {
        object: 'whatsapp_business_account',
        entry: [
          {
            changes: [
              {
                value: {
                  contacts: [{ wa_id: '5565999990077', profile: { name: 'Seu Zé' } }],
                  messages: [
                    {
                      from: '5565999990077',
                      id: 'w1',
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
      },
    });
    expect(r.statusCode).toBe(200);
    expect(mensageiro.enviadas[0]?.telefone).toBe('5565999990077');

    const lixo = await app.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      payload: { foo: 1 },
    });
    expect(lixo.statusCode).toBe(200);
  });
});
