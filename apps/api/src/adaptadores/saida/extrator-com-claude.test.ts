import type Anthropic from '@anthropic-ai/sdk';
import { RelogioFixo } from '@produdoc/aplicacao/testes';
import { describe, expect, it } from 'vitest';
import {
  ExtratorComClaude,
  LIMITES_PADRAO,
  VERSAO_DO_PROMPT,
  type ClienteDeMensagens,
} from './extrator-com-claude';

// Nenhum teste aqui chama a API real: o cliente é falso.
const resposta = (json: unknown, extra: Partial<Anthropic.Message> = {}): Anthropic.Message =>
  ({
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    stop_reason: 'end_turn',
    stop_sequence: null,
    content: [
      { type: 'thinking', thinking: '', signature: 'x' },
      { type: 'text', text: typeof json === 'string' ? json : JSON.stringify(json) },
    ],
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

const montar = (devolve: () => Anthropic.Message, limites = LIMITES_PADRAO) => {
  const cliente = new ClienteFalso(devolve);
  const extrator = new ExtratorComClaude(cliente, new RelogioFixo(), { ...limites });
  return { cliente, extrator };
};

const TODOS = [
  'comunidade',
  'areaHectares',
  'tipoDePosse',
  'atividades',
  'rendaAnualEstimada',
  'membros',
] as const;

describe('ExtratorComClaude', () => {
  it('converte a saída estruturada em sugestões, com confiança e trecho', async () => {
    const { extrator } = montar(() =>
      resposta({
        areaHectares: { valor: 10, confianca: 0.9, trecho: 'dez hectares' },
        tipoDePosse: { valor: 'arrendada', confianca: 0.8, trecho: 'arrendo' },
        atividades: { valor: ['pecuaria-de-leite'], confianca: 0.85, trecho: 'tiro leite' },
        membros: {
          valor: [{ nome: 'Maria', parentesco: 'conjuge' }],
          confianca: 0.6,
          trecho: 'minha esposa Maria',
        },
        naoSabe: ['rendaAnualEstimada'],
      }),
    );
    const r = await extrator.extrair(
      'tenho dez hectares, arrendo, tiro leite, minha esposa Maria',
      TODOS,
    );
    expect(r.sugestoes).toEqual([
      { campo: 'areaHectares', valor: 10, confianca: 0.9, trecho: 'dez hectares' },
      { campo: 'tipoDePosse', valor: 'arrendada', confianca: 0.8, trecho: 'arrendo' },
      { campo: 'atividades', valor: ['pecuaria-de-leite'], confianca: 0.85, trecho: 'tiro leite' },
      {
        campo: 'membros',
        valor: [{ nome: 'Maria', parentesco: 'conjuge' }],
        confianca: 0.6,
        trecho: 'minha esposa Maria',
      },
    ]);
    expect(r.naoSabe).toEqual(['rendaAnualEstimada']);
  });

  it('pede saída estruturada só dos campos vazios, com o prompt versionado e esforço baixo', async () => {
    const { cliente, extrator } = montar(() => resposta({ naoSabe: [] }));
    await extrator.extrair('bom dia', ['areaHectares', 'tipoDePosse']);
    const p = cliente.chamadas[0]!;
    expect(p.model).toBe('claude-opus-5-5');
    expect(p.max_tokens).toBe(LIMITES_PADRAO.maxTokensDeSaida);
    expect(p.output_config?.effort).toBe('low');
    const schema = p.output_config?.format?.schema as {
      properties: Record<string, unknown>;
      additionalProperties: boolean;
    };
    expect(Object.keys(schema.properties).sort()).toEqual([
      'areaHectares',
      'naoSabe',
      'tipoDePosse',
    ]);
    expect(schema.additionalProperties).toBe(false);
    expect(JSON.stringify(p.system)).toContain(VERSAO_DO_PROMPT);
  });

  it('não envia CPF nem telefone falados: números longos saem antes de ir ao provedor', async () => {
    const { cliente, extrator } = montar(() => resposta({ naoSabe: [] }));
    await extrator.extrair(
      'meu cpf é 529.982.247-25 e o zap 65 99999-0009, tenho 1.200 hectares',
      TODOS,
    );
    const enviado = JSON.stringify(cliente.chamadas[0]);
    expect(enviado).not.toMatch(/529|99999|0009/);
    expect(enviado).toContain('1.200 hectares');
  });

  it('troca também telefone fixo de 8 dígitos e não engole o que vem depois', async () => {
    const { cliente, extrator } = montar(() => resposta({ naoSabe: [] }));
    await extrator.extrair('liga no 3322-1100 e moro no Bananal, 1.200 hectares', TODOS);
    const enviado = JSON.stringify(cliente.chamadas[0]);
    expect(enviado).not.toContain('3322');
    expect(enviado).toContain('[número omitido] e moro no Bananal');
    expect(enviado).toContain('1.200 hectares');
  });

  it.each([
    ['CPF ditado com vírgulas', 'meu CPF é 529, 982, 247, 25 ok', '529'],
    ['RG de 7 dígitos', 'meu RG é 1234567 ok', '1234567'],
    ['celular entre parênteses', 'zap (65) 99999-0009 ok', '99999'],
  ])('omite %s e não deixa parêntese solto', async (_nome, fala, vazou) => {
    const { cliente, extrator } = montar(() => resposta({ naoSabe: [] }));
    await extrator.extrair(fala, TODOS);
    const enviado = JSON.stringify(cliente.chamadas[0]);
    expect(enviado).not.toContain(vazou);
    expect(enviado).not.toMatch(/\(\[número omitido/);
    expect(enviado).toContain('[número omitido] ok');
  });

  it('não omite número de área nem ano curto', async () => {
    const { cliente, extrator } = montar(() => resposta({ naoSabe: [] }));
    await extrator.extrair('tenho 12,5 hectares desde 2015 e 1.200 pés', TODOS);
    expect(JSON.stringify(cliente.chamadas[0])).toContain('12,5 hectares desde 2015 e 1.200 pés');
  });

  it('o prompt manda omitir área que não esteja em hectares (alqueire varia por região)', async () => {
    const { cliente, extrator } = montar(() => resposta({ naoSabe: [] }));
    await extrator.extrair('tenho 5 alqueires', TODOS);
    // Não amarra à redação: confere o sentido (só hectares, sem converter alqueire).
    const prompt = JSON.stringify(cliente.chamadas[0]?.system);
    expect(prompt).toMatch(/alqueire/);
    expect(prompt).toMatch(/hectares/);
    expect(prompt).toMatch(/não converta/);
  });

  it('nome de membro ou comunidade que não está na fala derruba a confiança', async () => {
    const { extrator } = montar(() =>
      resposta({
        comunidade: { valor: 'Lugar Inventado', confianca: 0.9, trecho: 'moro aqui' },
        membros: {
          valor: [{ nome: 'Fulano', parentesco: 'conjuge' }],
          confianca: 0.9,
          trecho: 'minha esposa',
        },
      }),
    );
    const r = await extrator.extrair('moro aqui com minha esposa', ['comunidade', 'membros']);
    expect(r.sugestoes.map((s) => s.confianca)).toEqual([0.5, 0.5]);
  });

  it('campo que o modelo põe nas sugestões e em "não sei" fica só em "não sei"', async () => {
    const { extrator } = montar(() =>
      resposta({
        areaHectares: { valor: 10, confianca: 0.9, trecho: 'dez hectares' },
        naoSabe: ['areaHectares'],
      }),
    );
    const r = await extrator.extrair('dez hectares, não sei', ['areaHectares']);
    expect(r.sugestoes).toEqual([]);
    expect(r.naoSabe).toEqual(['areaHectares']);
  });

  it('descarta campo não pedido, valor inválido e confiança fora da faixa é limitada', async () => {
    const { extrator } = montar(() =>
      resposta({
        areaHectares: { valor: -5, confianca: 0.9, trecho: 'x' },
        tipoDePosse: { valor: 'inventada', confianca: 0.9, trecho: 'x' },
        atividades: { valor: ['horticultura', 'ouro'], confianca: 7, trecho: 'horta' },
        comunidade: { valor: 'Bananal', confianca: 0.9, trecho: 'Bananal' },
        naoSabe: ['areaHectares', 'campoInexistente'],
      }),
    );
    const r = await extrator.extrair('faço horta em Bananal', ['atividades', 'areaHectares']);
    expect(r.sugestoes).toEqual([
      { campo: 'atividades', valor: ['horticultura'], confianca: 1, trecho: 'horta' },
    ]);
    expect(r.naoSabe).toEqual(['areaHectares']);
  });

  it('trecho que não está na fala derruba a confiança (sinal de invenção)', async () => {
    const { extrator } = montar(() =>
      resposta({ areaHectares: { valor: 10, confianca: 0.95, trecho: 'dez hectares' } }),
    );
    const r = await extrator.extrair('bom dia, tudo bem', ['areaHectares']);
    expect(r.sugestoes[0]?.confianca).toBeLessThan(0.7);
  });

  it('o trecho confere ignorando maiúsculas e acentos', async () => {
    const { extrator } = montar(() =>
      resposta({
        comunidade: { valor: 'São José', confianca: 0.9, trecho: 'comunidade sao jose' },
      }),
    );
    const r = await extrator.extrair('Moro na Comunidade São José', ['comunidade']);
    expect(r.sugestoes[0]?.confianca).toBe(0.9);
  });

  it.each([
    ['recusa', () => resposta({}, { stop_reason: 'refusal' })],
    ['corte por tamanho', () => resposta({}, { stop_reason: 'max_tokens' })],
    ['JSON inválido', () => resposta('isto não é json')],
    ['sem bloco de texto', () => resposta({}, { content: [] })],
  ])('falha de forma clara em %s (o chamador usa a reserva)', async (_nome, devolve) => {
    const { extrator } = montar(devolve);
    await expect(extrator.extrair('tenho dez hectares', TODOS)).rejects.toThrow();
  });

  it('erro do provedor sobe para o chamador', async () => {
    const cliente: ClienteDeMensagens = {
      criar: async () => {
        throw new Error('429');
      },
    };
    const extrator = new ExtratorComClaude(cliente, new RelogioFixo());
    await expect(extrator.extrair('tenho dez hectares', TODOS)).rejects.toThrow('429');
  });

  describe('limites de custo', () => {
    it('fala acima do limite de caracteres não é enviada (nem cortada em silêncio)', async () => {
      const { cliente, extrator } = montar(() => resposta({ naoSabe: [] }));
      const longa = 'a'.repeat(LIMITES_PADRAO.maxCaracteresDaFala + 1);
      await expect(extrator.extrair(longa, TODOS)).rejects.toThrow(/limite/i);
      expect(cliente.chamadas).toHaveLength(0);
    });

    it('para de chamar ao atingir o teto diário e volta no dia seguinte', async () => {
      const relogio = new RelogioFixo(new Date('2026-11-28T12:00:00Z'));
      const cliente = new ClienteFalso(() => resposta({ naoSabe: [] }));
      const extrator = new ExtratorComClaude(cliente, relogio, {
        ...LIMITES_PADRAO,
        chamadasPorDia: 2,
      });
      await extrator.extrair('oi um', TODOS);
      await extrator.extrair('oi dois', TODOS);
      await expect(extrator.extrair('oi três', TODOS)).rejects.toThrow(/teto/i);
      expect(cliente.chamadas).toHaveLength(2);
      relogio.instante = new Date('2026-11-29T12:00:00Z');
      await extrator.extrair('oi quatro', TODOS);
      expect(cliente.chamadas).toHaveLength(3);
    });

    it('sem campos vazios nem chama', async () => {
      const { cliente, extrator } = montar(() => resposta({ naoSabe: [] }));
      expect(await extrator.extrair('tenho dez hectares', [])).toEqual({
        sugestoes: [],
        naoSabe: [],
      });
      expect(cliente.chamadas).toHaveLength(0);
    });
  });
});
