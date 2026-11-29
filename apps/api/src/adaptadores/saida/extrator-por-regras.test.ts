import { NOMES_DOS_CAMPOS, type NomeDoCampo } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { ExtratorPorRegras } from './extrator-por-regras';

// Todas as falas abaixo são fictícias.
const extrator = new ExtratorPorRegras();
const extrair = (fala: string, campos: readonly NomeDoCampo[] = NOMES_DOS_CAMPOS) =>
  extrator.extrair(fala, campos);

const sugestao = async (fala: string, campo: NomeDoCampo) =>
  (await extrair(fala)).sugestoes.find((s) => s.campo === campo);

describe('ExtratorPorRegras', () => {
  describe('área em hectares', () => {
    it.each([
      ['tenho 10 hectares', 10],
      ['são dez hectare de terra', 10],
      ['uns 5 ha', 5],
      ['tenho 2,5 hectares', 2.5],
      ['uns 1.200 hectares', 1200],
      ['vinte e cinco hectares', 25],
      ['meio hectare só', 0.5],
      ['tenho 3 hectares e meio', 3.5],
    ])('"%s" -> %s', async (fala, valor) => {
      const s = await sugestao(fala, 'areaHectares');
      expect(s?.valor).toBe(valor);
      expect(s?.trecho.length).toBeGreaterThan(0);
    });

    it('"uns" e "mais ou menos" baixam a confiança', async () => {
      const exata = await sugestao('tenho 10 hectares', 'areaHectares');
      const aprox = await sugestao('uns 10 hectares', 'areaHectares');
      expect(exata?.confianca).toBeGreaterThanOrEqual(0.8);
      expect(aprox?.confianca).toBeLessThan(0.7);
    });

    it('duas áreas diferentes na mesma fala: fica a última, com confiança baixa', async () => {
      const s = await sugestao('tenho 10 hectares, não, são 12 hectares', 'areaHectares');
      expect(s?.valor).toBe(12);
      expect(s?.confianca).toBeLessThan(0.7);
    });

    it('a mesma área repetida não é contradição', async () => {
      const s = await sugestao('tenho 10 hectares, isso mesmo, tenho 10 hectares', 'areaHectares');
      expect(s?.valor).toBe(10);
      expect(s?.confianca).toBeGreaterThanOrEqual(0.8);
    });

    it('sem unidade de área, não sugere (10 vacas não são 10 hectares)', async () => {
      expect(await sugestao('tenho 10 vacas', 'areaHectares')).toBeUndefined();
    });
  });

  describe('tipo de posse', () => {
    it.each([
      ['a terra é própria', 'propria'],
      ['a terra é minha, tenho escritura', 'propria'],
      ['eu arrendo a terra de um vizinho', 'arrendada'],
      ['é terra arrendada', 'arrendada'],
      ['trabalho em parceria com o dono', 'parceria'],
      ['planto de meia', 'parceria'],
      ['é comodato', 'comodato'],
      ['a terra é emprestada do meu tio', 'comodato'],
      ['moro no assentamento', 'assentamento'],
      ['eu sou assentado', 'assentamento'],
      ['é posse, não tem escritura ainda', 'posse'],
    ] as const)('"%s" -> %s', async (fala, valor) => {
      const s = await sugestao(fala, 'tipoDePosse');
      expect(s?.valor).toBe(valor);
    });

    it('dois tipos diferentes: confiança baixa para o agricultor conferir', async () => {
      const s = await sugestao('a terra é própria mas arrendo um pedaço', 'tipoDePosse');
      expect(s).toBeDefined();
      expect(s!.confianca).toBeLessThan(0.7);
    });

    it('"minha mulher" não é posse', async () => {
      expect(await sugestao('minha mulher trabalha comigo', 'tipoDePosse')).toBeUndefined();
    });
  });

  describe('atividades', () => {
    it.each([
      ['tiro leite de umas vacas', ['pecuaria-de-leite']],
      ['crio gado de corte', ['pecuaria-de-corte']],
      ['tenho umas galinhas e uns porcos', ['avicultura', 'suinocultura']],
      ['crio peixe no tanque', ['piscicultura']],
      ['vendo mel das abelhas', ['apicultura']],
      ['faço horta e planto roça de milho', ['horticultura', 'lavoura-temporaria']],
      ['planto mandioca', ['lavoura-temporaria']],
      ['tenho pé de café', ['lavoura-permanente']],
      ['tenho pomar de laranja', ['fruticultura']],
      ['coleto castanha e pequi', ['extrativismo']],
      ['faço queijo para vender', ['agroindustria']],
    ])('"%s" -> %j', async (fala, esperado) => {
      const s = await sugestao(fala, 'atividades');
      expect([...(s?.valor as string[])].sort()).toEqual([...esperado].sort());
    });

    it('gado sem dizer se é de leite ou corte vale corte com confiança baixa', async () => {
      const s = await sugestao('eu crio gado', 'atividades');
      expect(s?.valor).toEqual(['pecuaria-de-corte']);
      expect(s!.confianca).toBeLessThan(0.7);
    });

    it('negação não conta: "não tenho gado"', async () => {
      expect(await sugestao('não tenho gado, só planto milho', 'atividades')).toMatchObject({
        valor: ['lavoura-temporaria'],
      });
    });

    it('fala sem atividade não sugere nada', async () => {
      expect(await sugestao('bom dia, tudo bem?', 'atividades')).toBeUndefined();
    });
  });

  describe('membros', () => {
    it('reconhece parentes com nome, com confiança baixa (não diz idade nem CPF)', async () => {
      const s = await sugestao('moro com minha esposa Maria e meu filho João', 'membros');
      expect(s?.valor).toEqual([
        { nome: 'Maria', parentesco: 'conjuge' },
        { nome: 'João', parentesco: 'filho-ou-filha' },
      ]);
      expect(s!.confianca).toBeLessThan(0.7);
    });

    it('sem nome com inicial maiúscula, não inventa membro', async () => {
      expect(await sugestao('moro com minha esposa e dois filhos', 'membros')).toBeUndefined();
    });
  });

  describe('comunidade', () => {
    it('"sou da comunidade Bananal"', async () => {
      const s = await sugestao('sou da comunidade Bananal', 'comunidade');
      expect(s?.valor).toBe('Bananal');
    });
    it('"comunidade São José do Rio Claro"', async () => {
      const s = await sugestao('moro na comunidade São José, perto da ponte', 'comunidade');
      expect(s?.valor).toBe('São José');
    });
  });

  describe('"não sei"', () => {
    it.each([
      ['não sei quantos hectares tem', 'areaHectares'],
      ['sei o tamanho da terra não', 'areaHectares'],
      ['não sei se a terra é própria ou posse', 'tipoDePosse'],
      ['não lembro o tamanho', 'areaHectares'],
      ['nao sei a area', 'areaHectares'],
    ] as const)('"%s" marca %s como não sabe e não sugere valor', async (fala, campo) => {
      const r = await extrair(fala);
      expect(r.naoSabe).toContain(campo);
      expect(r.sugestoes.find((s) => s.campo === campo)).toBeUndefined();
    });

    it('"não sei" solto, sem dizer de quê, não marca campo nenhum', async () => {
      const r = await extrair('não sei');
      expect(r).toEqual({ sugestoes: [], naoSabe: [] });
    });

    it('mistura: sabe a posse, não sabe a área', async () => {
      const r = await extrair('a terra é arrendada mas não sei quantos hectares tem');
      expect(r.naoSabe).toEqual(['areaHectares']);
      expect(r.sugestoes.map((s) => s.campo)).toEqual(['tipoDePosse']);
    });
  });

  describe('frases que não afirmam o que parecem (negação, terceiros, passado)', () => {
    // Negação, terceiros, intenção e "não é da terra" são IGNORADOS (nada é sugerido).
    it.each([
      ['não tenho 10 hectares', 'areaHectares'],
      ['meu vizinho tem 50 hectares', 'areaHectares'],
      ['quero comprar 20 hectares', 'areaHectares'],
      ['planejo comprar 20 hectares ano que vem', 'areaHectares'],
      ['trabalho na roça desde os 12 há muito tempo', 'areaHectares'],
      ['tenho 60 há 3 anos que moro aqui', 'areaHectares'],
      ['crio 30 há uns 5 anos', 'areaHectares'],
      ['não é própria', 'tipoDePosse'],
      ['na minha terra eu planto milho', 'tipoDePosse'],
      ['pago aluguel da casa na cidade', 'tipoDePosse'],
      ['moro na minha própria casa na cidade', 'tipoDePosse'],
      ['tenho moto própria', 'tipoDePosse'],
      ['a terra é do meu pai', 'tipoDePosse'],
      ['depois do café da manhã eu vou pra roça', 'atividades'],
      ['compro leite e farinha no mercado', 'atividades'],
      ['parei de criar porco', 'atividades'],
      ['meu vizinho cria galinha', 'atividades'],
      ['planejo criar peixe ano que vem', 'atividades'],
      ['Meu pai Deus o tenha', 'membros'],
      ['meu vizinho mora na comunidade Pedra Branca', 'comunidade'],
      ['não moro mais na comunidade São Jorge', 'comunidade'],
    ] as const)('"%s" é ignorado (%s)', async (fala, campo) => {
      expect(await sugestao(fala, campo)).toBeUndefined();
    });

    // Passado e frase sem afirmação clara saem com confiança baixa (campo marcado para revisão).
    it.each([
      ['antes eu tinha 30 hectares', 'areaHectares'],
      ['eu criava gado de leite, hoje não mais', 'atividades'],
      ['eu morava na comunidade Bananal, agora moro na cidade', 'comunidade'],
      ['é própria', 'tipoDePosse'],
    ] as const)('"%s" sai com confiança baixa (%s)', async (fala, campo) => {
      const s = await sugestao(fala, campo);
      expect(s).toBeDefined();
      expect(s!.confianca).toBeLessThan(0.7);
    });

    it('"há" só é unidade quando não é o verbo haver, e "ha" sem acento continua valendo', async () => {
      expect((await sugestao('tenho 12 ha de terra', 'areaHectares'))?.valor).toBe(12);
    });

    it('"sem" e "não" valem só para a parte da frase onde estão', async () => {
      expect((await sugestao('tenho 10 hectares sem escritura', 'areaHectares'))?.valor).toBe(10);
      expect((await sugestao('tenho 10 hectares sem escritura', 'tipoDePosse'))?.valor).toBe(
        'posse',
      );
      expect((await sugestao('crio galinha e não planto nada', 'atividades'))?.valor).toEqual([
        'avicultura',
      ]);
    });

    it.each([
      ['minha mãe Dona Maria', 'Maria'],
      ['meu pai Seu Antônio', 'Antônio'],
    ])('honorífico não vira nome: "%s"', async (fala, nome) => {
      const s = await sugestao(fala, 'membros');
      expect((s?.valor as { nome: string }[])[0]?.nome).toBe(nome);
    });

    it('"minha terra" não é posse própria; "a terra é minha" é', async () => {
      expect(await sugestao('na minha terra eu planto milho', 'tipoDePosse')).toBeUndefined();
      expect((await sugestao('a terra é minha', 'tipoDePosse'))?.valor).toBe('propria');
    });

    it('continua confiante no que o agricultor afirma na primeira pessoa', async () => {
      expect((await sugestao('tenho 10 hectares', 'areaHectares'))?.confianca).toBeGreaterThan(0.7);
      expect(
        (await sugestao('eu planto milho e crio porco', 'atividades'))?.confianca,
      ).toBeGreaterThan(0.7);
    });
  });

  describe('"não sei" e valor na mesma frase', () => {
    it('"não sei quantos filhos tenho, mas tenho 8 hectares": área sim, membros não sabe', async () => {
      const r = await extrair('não sei quantos filhos tenho, mas tenho 8 hectares');
      expect(r.sugestoes.map((s) => [s.campo, s.valor])).toEqual([['areaHectares', 8]]);
      expect(r.naoSabe).toEqual(['membros']);
    });

    it('um campo nunca sai ao mesmo tempo como sugestão e como "não sei"', async () => {
      const r = await extrair('não sei o tamanho da terra, tenho uns 8 hectares');
      expect(r).toEqual({ sugestoes: [], naoSabe: ['areaHectares'] });
    });
  });

  it('só devolve campos pedidos', async () => {
    const r = await extrair('tenho 10 hectares e a terra é própria', ['tipoDePosse']);
    expect(r.sugestoes.map((s) => s.campo)).toEqual(['tipoDePosse']);
  });

  it('o trecho é parte da fala original, com os acentos', async () => {
    const fala = 'Bom dia. Eu tenho dez hectares de terra. Obrigado.';
    const s = await sugestao(fala, 'areaHectares');
    expect(fala).toContain(s!.trecho);
    expect(s!.trecho).toMatch(/dez hectares/);
  });

  it('fala vazia ou sem informação devolve vazio', async () => {
    expect(await extrair('')).toEqual({ sugestoes: [], naoSabe: [] });
    expect(await extrair('obrigado, bom dia')).toEqual({ sugestoes: [], naoSabe: [] });
  });
});

describe('ExtratorPorRegras: objetivo (#119)', () => {
  it.each([
    'quero comprar umas vacas de leite',
    'estou precisando de um crédito para furar um poço',
    'pretendo aumentar a plantação de mandioca',
    'queria um financiamento pra fazer um galinheiro',
  ])('"%s" vira objetivo, com a fala da pessoa', async (fala) => {
    expect((await sugestao(fala, 'objetivo'))?.valor).toBe(fala);
  });

  it.each([
    'quero fazer o meu CAR',
    'quero consultar meu CAF',
    'preciso fazer um documento',
    'quero falar com alguém',
    'não quero comprar nada',
    'meu vizinho quer comprar um trator',
    'tenho 10 hectares',
  ])('"%s" não é objetivo', async (fala) => {
    expect(await sugestao(fala, 'objetivo')).toBeUndefined();
  });

  it('de uma história longa, pega só a frase do que a pessoa quer fazer', async () => {
    const s = await sugestao(
      'Tenho 12 hectares. Quero comprar um trator. Moro na comunidade Santa Luzia.',
      'objetivo',
    );
    expect(s?.valor).toBe('Quero comprar um trator');
  });
});

describe('ExtratorPorRegras: resposta curta à pergunta (#12)', () => {
  const responder = async (campo: NomeDoCampo, fala: string) =>
    (await extrator.extrair(fala, NOMES_DOS_CAMPOS, campo)).sugestoes.find((s) => s.campo === campo)
      ?.valor;

  it.each([
    ['areaHectares', '12', 12],
    ['areaHectares', 'uns vinte e cinco', 25],
    ['areaHectares', 'tenho 7 hectares.', 7],
    ['tipoDePosse', 'é minha', 'propria'],
    ['tipoDePosse', 'arrendada', 'arrendada'],
    ['atividades', 'milho e galinha', ['avicultura', 'lavoura-temporaria']],
    ['comunidade', 'na comunidade Santa Luzia', 'Santa Luzia'],
    ['comunidade', 'Santa Luzia.', 'Santa Luzia'],
    ['objetivo', 'comprar umas vacas', 'comprar umas vacas'],
    ['objetivo', 'um poço artesiano', 'um poço artesiano'],
  ] as const)('%s: "%s"', async (campo, fala, valor) => {
    expect(await responder(campo, fala)).toEqual(valor);
  });

  it.each([
    ['areaHectares', 'três alqueires'],
    ['tipoDePosse', 'de outra pessoa'],
    ['tipoDePosse', 'não é minha'],
    ['atividades', 'bom dia'],
    ['comunidade', 'obrigado'],
    ['comunidade', 'como assim?'],
    ['objetivo', 'sim'],
    ['objetivo', 'quero ver meu CAR'],
  ] as const)('%s: "%s" não é resposta', async (campo, fala) => {
    expect(await responder(campo, fala)).toBeUndefined();
  });
});
