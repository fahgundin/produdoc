import type Anthropic from '@anthropic-ai/sdk';
import type { EntradaDoValidador } from '@produdoc/aplicacao';
import {
  CifradorDeSenhaFalso,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  SessoesEmMemoria,
  ValidadorFixo,
} from '@produdoc/aplicacao/testes';
import {
  FichaDetalheSchema,
  ListaDeFichasSchema,
  RelatorioDeValidacaoSchema,
  AssuntoDoItemSchema,
  SituacaoDoItemSchema,
} from '@produdoc/contratos';
import { ASSUNTOS_DO_ITEM, SITUACOES_DO_ITEM } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { PoliticaDeValidacaoDeDemonstracao } from '../src/adaptadores/saida/politica-de-validacao';
import { ValidadorComClaude } from '../src/adaptadores/saida/validador-com-claude';
import { ValidadorComReserva } from '../src/adaptadores/saida/validador-com-reserva';
import { ValidadorPorRegras } from '../src/adaptadores/saida/validador-por-regras';
import { montarApp } from '../src/composicao';
import { carregarLoginsDeDemonstracao } from '../src/dados-ficticios';
import type { ClienteDeMensagens } from '../src/adaptadores/saida/extrator-com-claude';

// Nenhum teste aqui chama a API real: o cliente é falso.
const entrada = (parcial: Partial<EntradaDoValidador> = {}): EntradaDoValidador => ({
  municipio: 'Cuiabá',
  uf: 'MT',
  campos: {
    areaHectares: {
      valor: 10,
      origem: 'audio',
      confirmacao: 'rascunho',
      precisaRevisao: false,
    },
    tipoDePosse: {
      valor: 'propria',
      origem: 'audio',
      confirmacao: 'rascunho',
      precisaRevisao: false,
    },
    atividades: {
      valor: ['avicultura'],
      origem: 'audio',
      confirmacao: 'rascunho',
      precisaRevisao: false,
    },
  },
  membros: [],
  documentos: [],
  falas: [],
  verificacoes: [],
  podeUsarProvedorExterno: true,
  ...parcial,
});

const resposta = (json: unknown, extra: Partial<Anthropic.Message> = {}): Anthropic.Message =>
  ({
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    stop_reason: 'end_turn',
    stop_sequence: null,
    content: [{ type: 'text', text: typeof json === 'string' ? json : JSON.stringify(json) }],
    usage: { input_tokens: 10, output_tokens: 10 },
    ...extra,
  }) as unknown as Anthropic.Message;

class ClienteFalso implements ClienteDeMensagens {
  readonly chamadas: Anthropic.MessageCreateParamsNonStreaming[] = [];
  constructor(private readonly devolve: () => Anthropic.Message) {}
  async criar(params: Anthropic.MessageCreateParamsNonStreaming) {
    this.chamadas.push(params);
    return this.devolve();
  }
}

const claude = (devolve: () => Anthropic.Message, chamadasPorDia = 500) => {
  const cliente = new ClienteFalso(devolve);
  const validador = new ValidadorComClaude(cliente, new RelogioFixo(), {
    maxTokensDeSaida: 1000,
    maxCaracteresDasFalas: 300,
    chamadasPorDia,
  });
  return { cliente, validador };
};

describe('contrato: enums do relatório seguem os do domínio', () => {
  it('assuntos e situações aceitos são exatamente os do domínio', () => {
    for (const assunto of ASSUNTOS_DO_ITEM) {
      expect(AssuntoDoItemSchema.safeParse(assunto).success).toBe(true);
    }
    expect(AssuntoDoItemSchema.safeParse('inventado').success).toBe(false);
    expect(SituacaoDoItemSchema.options).toEqual([...SITUACOES_DO_ITEM]);
  });
});

describe('PoliticaDeValidacaoDeDemonstracao', () => {
  it('só ficha fictícia pode ir ao provedor externo', () => {
    const politica = new PoliticaDeValidacaoDeDemonstracao();
    const ficha = (id: string, telefone: string) => ({ id, telefone: { valor: telefone } });
    expect(politica.provedorExternoPermitido(ficha('demo-1', '5565900000000') as never)).toBe(true);
    expect(politica.provedorExternoPermitido(ficha('f-9', '5565999990077') as never)).toBe(false);
  });
});

describe('ValidadorPorRegras', () => {
  const validar = (falas: string[], parcial: Partial<EntradaDoValidador> = {}) =>
    new ValidadorPorRegras().validar(entrada({ falas, ...parcial }));

  it('fala de arrendamento com posse própria registrada: inconsistente, com o trecho', async () => {
    const r = await validar(['eu arrendo a terra do vizinho']);
    expect(r.identificacao).toBe('regras-v1');
    expect(r.itens).toMatchObject([
      {
        assunto: 'tipoDePosse',
        situacao: 'inconsistente',
        origem: 'agente',
        evidencia: '"eu arrendo a terra do vizinho"',
      },
    ]);
  });

  it('negação ("não arrendo") não conta', async () => {
    expect((await validar(['não arrendo, a terra é minha'])).itens).toEqual([]);
  });

  it('dois tipos de posse nas falas: pergunta ao agricultor', async () => {
    const r = await validar(['parte é terra própria', 'e parte eu arrendo']);
    expect(r.itens).toMatchObject([
      { assunto: 'tipoDePosse', situacao: 'perguntar-ao-agricultor' },
    ]);
  });

  it('área dita diferente da registrada: inconsistente; dentro da tolerância: nada', async () => {
    const dita = await validar(['tenho 25 hectares']);
    expect(dita.itens).toMatchObject([{ assunto: 'areaHectares', situacao: 'inconsistente' }]);
    expect((await validar(['tenho 10,5 hectares'])).itens).toEqual([]);
  });

  it('sem falas, sem achados', async () => {
    expect((await validar([])).itens).toEqual([]);
  });
});

describe('ValidadorComClaude', () => {
  const achado = {
    assunto: 'tipoDePosse',
    situacao: 'inconsistente',
    justificativa: 'Disse que arrenda, mas a posse registrada é própria.',
    tipoDeEvidencia: 'fala',
    evidencia: 'eu arrendo a terra',
  };

  it('converte a saída estruturada; evidência de fala vem entre aspas e origem é agente', async () => {
    const { validador, cliente } = claude(() => resposta({ itens: [achado] }));
    const r = await validador.validar(entrada({ falas: ['Eu arrendo a terra do vizinho'] }));
    expect(r.identificacao).toBe('claude-opus-5-5/validacao-de-cadastro-v1');
    expect(r.itens).toEqual([
      {
        assunto: 'tipoDePosse',
        situacao: 'inconsistente',
        justificativa: achado.justificativa,
        evidencia: '"eu arrendo a terra"',
        origem: 'agente',
      },
    ]);
    expect(cliente.chamadas).toHaveLength(1);
  });

  it('descarta item cuja evidência de fala não está nas falas, e assunto ou situação inválidos', async () => {
    const { validador } = claude(() =>
      resposta({
        itens: [
          { ...achado, evidencia: 'frase inventada' },
          { ...achado, assunto: 'cpf' },
          { ...achado, situacao: 'ok' },
          { ...achado, justificativa: '  ' },
          { ...achado, tipoDeEvidencia: 'outra' },
        ],
      }),
    );
    expect((await validador.validar(entrada({ falas: ['eu arrendo a terra'] }))).itens).toEqual([]);
  });

  it('nunca manda CPF, telefone nem nomes; números longos falados são omitidos', async () => {
    const { validador, cliente } = claude(() => resposta({ itens: [] }));
    await validador.validar(
      entrada({
        falas: ['meu cpf é 529 982 247 25 e meu zap 65 99999-0077'],
        membros: [{ parentesco: 'conjuge', idade: 40 }],
      }),
    );
    const enviado = JSON.stringify(cliente.chamadas[0]);
    expect(enviado).not.toMatch(/529|99999|0077/);
    expect(enviado).toContain('[número omitido]');
  });

  it('com a política negando, nem chama o provedor', async () => {
    const { validador, cliente } = claude(() => resposta({ itens: [] }));
    await expect(validador.validar(entrada({ podeUsarProvedorExterno: false }))).rejects.toThrow(
      /política/,
    );
    expect(cliente.chamadas).toHaveLength(0);
  });

  it('falas grandes demais, teto diário, recusa, corte e resposta inválida viram erro', async () => {
    const grandes = claude(() => resposta({ itens: [] }));
    await expect(grandes.validador.validar(entrada({ falas: ['x'.repeat(301)] }))).rejects.toThrow(
      /limite de tamanho/,
    );
    expect(grandes.cliente.chamadas).toHaveLength(0);

    const teto = claude(() => resposta({ itens: [] }), 1);
    await teto.validador.validar(entrada());
    await expect(teto.validador.validar(entrada())).rejects.toThrow(/Teto diário/);

    const falhas: [Partial<Anthropic.Message>, RegExp][] = [
      [{ stop_reason: 'refusal' }, /recusou/],
      [{ stop_reason: 'max_tokens' }, /cortada/],
      [{ content: [] }, /sem texto/],
    ];
    for (const [extra, erro] of falhas) {
      const { validador } = claude(() => resposta({ itens: [] }, extra));
      await expect(validador.validar(entrada())).rejects.toThrow(erro);
    }
    const { validador } = claude(() => resposta('não é json'));
    await expect(validador.validar(entrada())).rejects.toThrow(/não é JSON/);
  });
});

describe('ValidadorComReserva', () => {
  it('usa o principal; se ele falhar, usa a reserva e avisa', async () => {
    const reserva = new ValidadorFixo([]);
    const falhas: unknown[] = [];
    const ok = new ValidadorFixo([]);
    await new ValidadorComReserva(ok, reserva).validar(entrada());
    expect(ok.entradas).toHaveLength(1);
    expect(reserva.entradas).toHaveLength(0);

    const ruim = new ValidadorFixo([], new Error('rede'));
    await new ValidadorComReserva(ruim, reserva, (e) => falhas.push(e)).validar(entrada());
    expect(reserva.entradas).toHaveLength(1);
    expect(falhas).toHaveLength(1);
  });

  it('sem permissão, vai direto à reserva, sem tocar o principal', async () => {
    const principal = new ValidadorFixo([]);
    const reserva = new ValidadorFixo([]);
    await new ValidadorComReserva(principal, reserva).validar(
      entrada({ podeUsarProvedorExterno: false }),
    );
    expect(principal.entradas).toHaveLength(0);
    expect(reserva.entradas).toHaveLength(1);
  });
});

describe('composição do validador', () => {
  it('sem chave ou sem VALIDACAO_COM_CLAUDE=sim: regras; com os dois: Claude com reserva', () => {
    const antes = {
      chave: process.env.ANTHROPIC_API_KEY,
      flag: process.env.VALIDACAO_COM_CLAUDE,
    };
    try {
      const validador = () => montarApp({ log: false }).dependencias.validador;
      delete process.env.ANTHROPIC_API_KEY;
      delete process.env.VALIDACAO_COM_CLAUDE;
      expect(validador()).toBeInstanceOf(ValidadorPorRegras);
      process.env.ANTHROPIC_API_KEY = 'chave-falsa-de-teste';
      expect(validador()).toBeInstanceOf(ValidadorPorRegras);
      process.env.VALIDACAO_COM_CLAUDE = 'sim';
      expect(validador()).toBeInstanceOf(ValidadorComReserva);
    } finally {
      for (const [nome, valor] of [
        ['ANTHROPIC_API_KEY', antes.chave],
        ['VALIDACAO_COM_CLAUDE', antes.flag],
      ] as const) {
        if (valor === undefined) delete process.env[nome];
        else process.env[nome] = valor;
      }
    }
  });
});

describe('o relatório sai pela API no formato do contrato', () => {
  it('lead do WhatsApp com os campos mínimos é validado e o relatório vem pelo painel', async () => {
    const usuarios = new RepositorioDeUsuariosEmMemoria();
    const cifrador = new CifradorDeSenhaFalso();
    await carregarLoginsDeDemonstracao(usuarios, cifrador);
    const montado = montarApp({
      repositorio: new RepositorioDeFichasEmMemoria(),
      usuarios,
      cifrador,
      sessoes: new SessoesEmMemoria(),
      mensageiro: new MensageiroEspiao(),
      ids: new GeradorDeIdSequencial(),
      relogio: new RelogioFixo(),
      segredoDoWebhookWhatsApp: 'segredo-de-teste',
      log: false,
    });
    const falar = async (texto: string, id: string) => {
      await montado.app.inject({
        method: 'POST',
        url: '/webhooks/whatsapp',
        headers: { 'x-webhook-secret': 'segredo-de-teste' },
        payload: {
          event: 'messages.upsert',
          instance: 'produdoc',
          data: {
            key: { remoteJid: '556599990077@s.whatsapp.net', fromMe: false, id },
            pushName: 'Seu Zé',
            message: { conversation: texto },
          },
        },
      });
      await montado.webhookOcioso();
    };
    await falar('oi', 'M1');
    await falar('sim', 'M1b');
    await falar('tenho 10 hectares, a terra é arrendada e crio galinha', 'M2');

    const entrou = await montado.app.inject({
      method: 'POST',
      url: '/sessoes',
      payload: { email: 'tecnica@cooperativa-exemplo.org', senha: 'demo-produdoc' },
    });
    const autorizacao = { authorization: `Bearer ${(entrou.json() as { token: string }).token}` };
    const lista = await montado.app.inject({ method: 'GET', url: '/fichas', headers: autorizacao });
    const itens = (lista.json() as { itens: { id: string; etapa: string }[] }).itens;
    const ficha = itens.find((f) => f.etapa === 'novo-lead');
    expect(ficha).toBeDefined();
    expect(ListaDeFichasSchema.safeParse(lista.json()).success).toBe(true);

    const detalhe = await montado.app.inject({
      method: 'GET',
      url: `/fichas/${ficha!.id}`,
      headers: autorizacao,
    });
    const corpo = FichaDetalheSchema.parse(detalhe.json());
    expect(corpo.validacao).not.toBeNull();
    expect(RelatorioDeValidacaoSchema.safeParse(corpo.validacao).success).toBe(true);
    expect(corpo.indicadorDeValidacao).toBe(corpo.validacao!.indicador);
    expect(JSON.stringify(corpo.validacao)).not.toMatch(/\d{11}/);
  });
});

/**
 * Bateria de fichas FICTÍCIAS com problemas conhecidos (#26). Mede o validador por regras (o padrão,
 * sem rede). A taxa registrada em docs/integracoes/validador.md vem daqui. O validador com modelo de
 * linguagem não entra: exige chave e ficha fictícia, e custa dinheiro.
 */
describe('bateria de fichas fictícias do validador por regras', () => {
  const BATERIA: {
    nome: string;
    falas: string[];
    esperado: 'tipoDePosse' | 'areaHectares' | null;
  }[] = [
    { nome: 'arrenda, registrada própria', falas: ['eu arrendo a terra'], esperado: 'tipoDePosse' },
    {
      nome: 'aluga, registrada própria',
      falas: ['pago aluguel, alugo um pedaço'],
      esperado: 'tipoDePosse',
    },
    { nome: 'meeiro, registrada própria', falas: ['trabalho de meeiro'], esperado: 'tipoDePosse' },
    {
      nome: 'assentado, registrada própria',
      falas: ['moro no assentamento'],
      esperado: 'tipoDePosse',
    },
    { nome: 'área 30 ha, registrada 10', falas: ['são 30 hectares'], esperado: 'areaHectares' },
    { nome: 'área 2 ha, registrada 10', falas: ['uns 2 ha só'], esperado: 'areaHectares' },
    {
      nome: 'dois tipos de posse',
      falas: ['terra própria', 'e arrendo mais um pedaço'],
      esperado: 'tipoDePosse',
    },
    {
      nome: 'sem problema: terra própria',
      falas: ['a terra é minha, terra própria'],
      esperado: null,
    },
    { nome: 'sem problema: 10 hectares', falas: ['tenho 10 hectares'], esperado: null },
    { nome: 'sem problema: área aproximada', falas: ['tenho 10,5 hectares'], esperado: null },
    { nome: 'negação de arrendamento', falas: ['não arrendo nada'], esperado: null },
    { nome: 'sem falas', falas: [], esperado: null },
  ];

  it('acerta o que a bateria espera (taxa registrada em docs/integracoes/validador.md)', async () => {
    let acertos = 0;
    for (const caso of BATERIA) {
      const { itens } = await new ValidadorPorRegras().validar(entrada({ falas: caso.falas }));
      const achou = itens.map((i) => i.assunto);
      const acertou =
        caso.esperado === null
          ? achou.length === 0
          : achou.length === 1 && achou[0] === caso.esperado;
      if (!acertou)
        console.warn(`bateria: errou em "${caso.nome}" (achou ${achou.join(',') || 'nada'})`);
      if (acertou) acertos += 1;
    }
    console.warn(`bateria: ${acertos}/${BATERIA.length}`);
    expect(acertos / BATERIA.length).toBeGreaterThanOrEqual(0.9);
  });
});
