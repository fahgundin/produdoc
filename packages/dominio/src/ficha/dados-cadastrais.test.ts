import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { DadosCadastrais } from './dados-cadastrais';

const t0 = new Date('2026-11-28T12:00:00Z');
const t1 = new Date('2026-11-29T12:00:00Z');
const t2 = new Date('2026-11-30T12:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

describe('DadosCadastrais', () => {
  it('começa vazio', () => {
    const dados = DadosCadastrais.vazio();
    expect(dados.campo('areaHectares')).toBeUndefined();
    expect(dados.preenchidos()).toEqual([]);
  });

  describe('origem e confirmação', () => {
    it.each(['audio', 'texto', 'foto'] as const)(
      'dado de origem %s nasce como rascunho',
      (origem) => {
        const dados = DadosCadastrais.vazio();
        dados.registrar('areaHectares', 12.5, origem, t0);
        expect(dados.campo('areaHectares')).toMatchObject({
          valor: 12.5,
          origem,
          confirmacao: 'rascunho',
          registradoEm: t0,
          historico: [],
        });
      },
    );

    it('dado informado pelo intermediário já nasce confirmado por ele', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar('tipoDePosse', 'arrendada', 'intermediario', t0);
      expect(dados.campo('tipoDePosse')?.confirmacao).toBe('confirmado-pelo-intermediario');
    });

    it('agricultor confirma rascunho; intermediário confirma qualquer estado', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar('comunidade', 'Bananal', 'audio', t0);
      dados.confirmar('comunidade', 'agricultor', t1);
      expect(dados.campo('comunidade')).toMatchObject({
        confirmacao: 'confirmado-pelo-agricultor',
        confirmadoEm: t1,
      });
      dados.confirmar('comunidade', 'intermediario', t2);
      expect(dados.campo('comunidade')?.confirmacao).toBe('confirmado-pelo-intermediario');
    });

    it('confirmação do agricultor não rebaixa a do intermediário', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar('comunidade', 'Bananal', 'intermediario', t0);
      dados.confirmar('comunidade', 'agricultor', t1);
      expect(dados.campo('comunidade')?.confirmacao).toBe('confirmado-pelo-intermediario');
    });

    it('não confirma campo vazio', () => {
      expect(() => DadosCadastrais.vazio().confirmar('areaHectares', 'agricultor', t0)).toThrow(
        erro('CAMPO_VAZIO'),
      );
    });
  });

  describe('correção e histórico', () => {
    it('corrigir preserva o valor anterior no histórico e volta a ser rascunho', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar('areaHectares', 10, 'audio', t0);
      dados.confirmar('areaHectares', 'agricultor', t1);
      dados.registrar('areaHectares', 12, 'audio', t2);
      const campo = dados.campo('areaHectares');
      expect(campo).toMatchObject({ valor: 12, confirmacao: 'rascunho', registradoEm: t2 });
      expect(campo?.historico).toEqual([
        {
          valor: 10,
          origem: 'audio',
          confirmacao: 'confirmado-pelo-agricultor',
          registradoEm: t0,
          confirmadoEm: t1,
          substituidoEm: t2,
        },
      ]);
    });

    it('fala do agricultor não sobrescreve dado conferido pelo intermediário', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar('areaHectares', 10, 'intermediario', t0);
      expect(() => dados.registrar('areaHectares', 99, 'audio', t1)).toThrow(
        erro('CAMPO_CONFERIDO_PELO_INTERMEDIARIO'),
      );
      dados.registrar('areaHectares', 11, 'intermediario', t1);
      expect(dados.campo('areaHectares')?.valor).toBe(11);
    });

    it('registrar o mesmo valor não gera histórico novo', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar('comunidade', 'Bananal', 'audio', t0);
      dados.registrar('comunidade', 'Bananal', 'texto', t1);
      expect(dados.campo('comunidade')?.historico).toEqual([]);
    });
  });

  describe('validação dos valores', () => {
    it.each([
      ['areaHectares', 0, 'AREA_INVALIDA'],
      ['areaHectares', -3, 'AREA_INVALIDA'],
      ['areaHectares', Number.NaN, 'AREA_INVALIDA'],
      ['rendaAnualEstimada', -1, 'RENDA_INVALIDA'],
      ['comunidade', '  ', 'TEXTO_VAZIO'],
      ['tipoDePosse', 'grilada', 'TIPO_DE_POSSE_INVALIDO'],
      ['atividades', [], 'ATIVIDADES_VAZIAS'],
      ['atividades', ['mineracao'], 'ATIVIDADE_INVALIDA'],
      ['linhaDeCredito', 'Pronaf Custeio!', 'LINHA_DE_CREDITO_INVALIDA'],
    ] as const)('%s = %o → %s', (campo, valor, codigo) => {
      expect(() =>
        // @ts-expect-error valores inválidos de propósito
        DadosCadastrais.vazio().registrar(campo, valor, 'intermediario', t0),
      ).toThrow(erro(codigo));
    });

    it('a linha de crédito pretendida vira identificador em minúsculas', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar('linhaDeCredito', ' Pronaf-Custeio ', 'texto', t0);
      expect(dados.campo('linhaDeCredito')?.valor).toBe('pronaf-custeio');
    });

    it('normaliza texto e remove atividades repetidas', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar('comunidade', '  Bananal  ', 'texto', t0);
      dados.registrar(
        'atividades',
        ['pecuaria-de-leite', 'horticultura', 'pecuaria-de-leite'],
        'audio',
        t0,
      );
      expect(dados.campo('comunidade')?.valor).toBe('Bananal');
      expect(dados.campo('atividades')?.valor).toEqual(['pecuaria-de-leite', 'horticultura']);
    });
  });

  describe('membros da família', () => {
    it('aceita membros com CPF opcional e guarda o CPF validado', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar(
        'membros',
        [
          {
            nome: 'Maria Exemplo',
            parentesco: 'responsavel',
            dataNascimento: '1961-03-10',
            cpf: '529.982.247-25',
          },
          { nome: 'Pedro Exemplo', parentesco: 'filho-ou-filha', idade: 19 },
        ],
        'audio',
        t0,
      );
      const membros = dados.campo('membros')?.valor;
      expect(membros?.[0]?.cpf?.mascarado()).toBe('***.982.247-**');
      expect(membros?.[1]).toMatchObject({ nome: 'Pedro Exemplo', idade: 19 });
    });

    it.each([
      [{ nome: 'X', parentesco: 'responsavel' }, 'NOME_INVALIDO'],
      [{ nome: 'Ana', parentesco: 'vizinha' }, 'PARENTESCO_INVALIDO'],
      [{ nome: 'Ana', parentesco: 'conjuge', idade: 140 }, 'IDADE_INVALIDA'],
      [{ nome: 'Ana', parentesco: 'conjuge', dataNascimento: '10/03/1961' }, 'DATA_INVALIDA'],
      [{ nome: 'Ana', parentesco: 'conjuge', cpf: '111' }, 'CPF_INVALIDO'],
    ])('recusa membro %o', (membro, codigo) => {
      expect(() =>
        // @ts-expect-error valores inválidos de propósito
        DadosCadastrais.vazio().registrar('membros', [membro], 'texto', t0),
      ).toThrow(erro(codigo));
    });

    it('só um responsável', () => {
      const responsavel = { nome: 'Ana', parentesco: 'responsavel' } as const;
      expect(() =>
        DadosCadastrais.vazio().registrar(
          'membros',
          [responsavel, { ...responsavel, nome: 'Rui' }],
          'texto',
          t0,
        ),
      ).toThrow(erro('MAIS_DE_UM_RESPONSAVEL'));
    });
  });

  it('foto e restaurar são inversos (CPF volta como objeto de valor)', () => {
    const dados = DadosCadastrais.vazio();
    dados.registrar(
      'membros',
      [{ nome: 'Ana', parentesco: 'responsavel', cpf: '52998224725' }],
      'audio',
      t0,
    );
    dados.registrar('areaHectares', 10, 'audio', t0);
    dados.registrar('areaHectares', 12, 'intermediario', t1);
    const restaurado = DadosCadastrais.restaurar(dados.foto());
    expect(restaurado.foto()).toEqual(dados.foto());
    expect(restaurado.campo('membros')?.valor[0]?.cpf?.valor).toBe('52998224725');
  });

  describe('marca de revisão (confiança baixa)', () => {
    it('dado registrado com precisaRevisao fica marcado, e o padrão é não marcar', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar('areaHectares', 10, 'audio', t0, { precisaRevisao: true });
      dados.registrar('comunidade', 'Bananal', 'audio', t0);
      expect(dados.campo('areaHectares')?.precisaRevisao).toBe(true);
      expect(dados.campo('comunidade')?.precisaRevisao).toBeFalsy();
    });

    it('a conferência do intermediário tira a marca; a do agricultor não', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar('areaHectares', 10, 'audio', t0, { precisaRevisao: true });
      dados.confirmar('areaHectares', 'agricultor', t1);
      expect(dados.campo('areaHectares')?.precisaRevisao).toBe(true);
      dados.confirmar('areaHectares', 'intermediario', t2);
      expect(dados.campo('areaHectares')?.precisaRevisao).toBe(false);
    });

    it('o intermediário corrigindo o valor também tira a marca, e a versão marcada vai ao histórico', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar('areaHectares', 10, 'audio', t0, { precisaRevisao: true });
      dados.registrar('areaHectares', 12, 'intermediario', t1);
      expect(dados.campo('areaHectares')?.precisaRevisao).toBeFalsy();
      expect(dados.campo('areaHectares')?.historico[0]?.precisaRevisao).toBe(true);
    });

    it('sobrevive a foto e restaurar; foto antiga, sem a marca, continua válida', () => {
      const dados = DadosCadastrais.vazio();
      dados.registrar('areaHectares', 10, 'audio', t0, { precisaRevisao: true });
      const volta = DadosCadastrais.restaurar(dados.foto());
      expect(volta.campo('areaHectares')?.precisaRevisao).toBe(true);
      const antiga = DadosCadastrais.restaurar({
        areaHectares: {
          valor: 3,
          origem: 'audio',
          confirmacao: 'rascunho',
          registradoEm: t0,
          historico: [],
        },
      });
      expect(antiga.campo('areaHectares')?.precisaRevisao).toBeFalsy();
    });
  });
});

describe('campo contestado pelo agricultor (devolutiva, #13)', () => {
  const quando = new Date('2026-11-28T12:00:00Z');
  const comArea = () => {
    const dados = DadosCadastrais.vazio();
    dados.registrar('areaHectares', 20, 'audio', quando);
    return dados;
  };

  it('fica em aberto, marcado para revisão, sem perder o que foi dito', () => {
    const dados = comArea();
    expect(dados.emAberto('areaHectares')).toBe(false);
    dados.contestar('areaHectares');
    expect(dados.emAberto('areaHectares')).toBe(true);
    expect(dados.campo('areaHectares')).toMatchObject({
      valor: 20,
      confirmacao: 'rascunho',
      precisaRevisao: true,
    });
  });

  it('dizer de novo, mesmo valor ou outro, fecha o campo', () => {
    for (const valor of [20, 25]) {
      const dados = comArea();
      dados.contestar('areaHectares');
      dados.registrar('areaHectares', valor, 'texto', quando);
      expect(dados.emAberto('areaHectares')).toBe(false);
      expect(dados.campo('areaHectares')?.valor).toBe(valor);
    }
  });

  it('confirmação fecha o campo', () => {
    const dados = comArea();
    dados.contestar('areaHectares');
    dados.confirmar('areaHectares', 'intermediario', quando);
    expect(dados.emAberto('areaHectares')).toBe(false);
  });

  it('não reabre o que o intermediário conferiu', () => {
    const dados = comArea();
    dados.confirmar('areaHectares', 'intermediario', quando);
    dados.contestar('areaHectares');
    expect(dados.emAberto('areaHectares')).toBe(false);
  });

  it('a marca sobrevive à gravação', () => {
    const dados = comArea();
    dados.contestar('areaHectares');
    expect(DadosCadastrais.restaurar(dados.foto()).emAberto('areaHectares')).toBe(true);
  });
});
