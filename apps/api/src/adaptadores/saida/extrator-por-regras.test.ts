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
      const s = await sugestao('10 hectares, isso mesmo, 10 hectares', 'areaHectares');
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
