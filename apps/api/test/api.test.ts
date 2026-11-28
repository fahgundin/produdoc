import {
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
} from '@produdoc/aplicacao/testes';
import {
  ErroSchema,
  FichaDetalheSchema,
  ListaDeFichasSchema,
  SituacaoDeDocumentoSchema,
  TipoDeDocumentoSchema,
} from '@produdoc/contratos';
import { SITUACOES_DE_DOCUMENTO, TIPOS_DE_DOCUMENTO } from '@produdoc/dominio';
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
