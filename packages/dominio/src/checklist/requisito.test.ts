import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { Requisito, type DadosNovoRequisito } from './requisito';

const t0 = new Date('2026-11-28T12:00:00Z');
const t1 = new Date('2026-12-05T12:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

const dados = (extra: Partial<DadosNovoRequisito> = {}): DadosNovoRequisito => ({
  id: 'contrato-arrendamento',
  nome: 'Contrato de arrendamento',
  nomeSimples: 'o contrato de arrendamento da terra',
  descricao: 'Contrato entre o dono da terra e a família.',
  camada: 3,
  orgaoEmissor: 'Cartório',
  linkDeReferencia: 'https://www.gov.br/incra/pt-br',
  regras: [{ tiposDePosse: ['arrendada'] }],
  revisadoPor: 'adm-coop',
  agora: t0,
  ...extra,
});

describe('Requisito', () => {
  it('nasce ativo, com data de revisão e quem revisou', () => {
    const r = Requisito.criar(dados());
    expect(r).toMatchObject({ id: 'contrato-arrendamento', situacao: 'ativo', ativo: true });
    expect(r.revisadoEm).toEqual(t0);
    expect(r.revisadoPor).toBe('adm-coop');
    expect(r.dados).toMatchObject({ camada: 3, orgaoEmissor: 'Cartório' });
  });

  it('recusa requisito sem link de referência', () => {
    expect(() => Requisito.criar(dados({ linkDeReferencia: '' }))).toThrow(
      erro('LINK_DE_REFERENCIA_OBRIGATORIO'),
    );
    expect(() => Requisito.criar(dados({ linkDeReferencia: '   ' }))).toThrow(
      erro('LINK_DE_REFERENCIA_OBRIGATORIO'),
    );
  });

  it.each(['norma interna', 'ftp://exemplo.org/norma', 'http://', 'https://a b.com'])(
    'recusa link que não é http(s): %s',
    (link) => {
      expect(() => Requisito.criar(dados({ linkDeReferencia: link }))).toThrow(
        erro('LINK_DE_REFERENCIA_INVALIDO'),
      );
    },
  );

  it.each([
    [{ nome: ' ' }, 'NOME_INVALIDO'],
    [{ nomeSimples: '' }, 'NOME_SIMPLES_INVALIDO'],
    [{ camada: 9 as never }, 'CAMADA_INVALIDA'],
    [{ orgaoEmissor: ' ' }, 'ORGAO_EMISSOR_VAZIO'],
    [{ validadeEmDias: 0 }, 'VALIDADE_INVALIDA'],
    [{ validadeEmDias: 1.5 }, 'VALIDADE_INVALIDA'],
    [{ revisadoPor: ' ' }, 'REVISOR_OBRIGATORIO'],
    [{ id: ' ' }, 'ID_OBRIGATORIO'],
    [{ regras: [{}] }, 'REGRA_INVALIDA'],
  ] as const)('recusa dados inválidos %o', (extra, codigo) => {
    expect(() => Requisito.criar(dados(extra as Partial<DadosNovoRequisito>))).toThrow(
      erro(codigo),
    );
  });

  it('guarda a validade quando houver', () => {
    expect(Requisito.criar(dados({ validadeEmDias: 90 })).dados.validadeEmDias).toBe(90);
    expect(Requisito.criar(dados()).dados.validadeEmDias).toBeUndefined();
  });

  describe('revisar', () => {
    it('muda o conteúdo, valida de novo e registra a data e o revisor', () => {
      const r = Requisito.criar(dados({ validadeEmDias: 90 }));
      r.revisar(
        {
          nomeSimples: 'o contrato de arrendamento',
          camada: 2,
          orgaoEmissor: null,
          validadeEmDias: null,
          linkDeReferencia: 'https://www.planalto.gov.br/',
          regras: [{ tiposDePosse: ['arrendada', 'parceria'] }],
        },
        'tec-coop',
        t1,
      );
      expect(r.dados).toMatchObject({
        nomeSimples: 'o contrato de arrendamento',
        camada: 2,
        linkDeReferencia: 'https://www.planalto.gov.br/',
        regras: [{ tiposDePosse: ['arrendada', 'parceria'] }],
      });
      expect(r.dados.orgaoEmissor).toBeUndefined();
      expect(r.dados.validadeEmDias).toBeUndefined();
      expect([r.revisadoEm, r.revisadoPor]).toEqual([t1, 'tec-coop']);
    });

    it('mantém o que não foi informado', () => {
      const r = Requisito.criar(dados({ validadeEmDias: 90 }));
      r.revisar({ descricao: 'Novo texto' }, 'tec-coop', t1);
      expect(r.dados).toMatchObject({
        nome: 'Contrato de arrendamento',
        descricao: 'Novo texto',
        orgaoEmissor: 'Cartório',
        validadeEmDias: 90,
      });
    });

    it('não deixa tirar o link e não muda nada se a revisão for inválida', () => {
      const r = Requisito.criar(dados());
      expect(() => r.revisar({ linkDeReferencia: ' ' }, 'tec-coop', t1)).toThrow(
        erro('LINK_DE_REFERENCIA_OBRIGATORIO'),
      );
      expect(() => r.revisar({ nome: 'x' }, ' ', t1)).toThrow(erro('REVISOR_OBRIGATORIO'));
      expect([r.revisadoEm, r.revisadoPor]).toEqual([t0, 'adm-coop']);
    });
  });

  describe('situação', () => {
    it('inativar e reativar também registram quem e quando', () => {
      const r = Requisito.criar(dados());
      r.alterarSituacao('inativo', 'adm-coop', t1);
      expect([r.situacao, r.ativo, r.revisadoEm]).toEqual(['inativo', false, t1]);
      r.alterarSituacao('ativo', 'tec-coop', t0);
      expect([r.ativo, r.revisadoPor]).toEqual([true, 'tec-coop']);
    });

    it('recusa situação desconhecida', () => {
      expect(() => Requisito.criar(dados()).alterarSituacao('arquivado' as never, 'x', t1)).toThrow(
        erro('SITUACAO_INVALIDA'),
      );
    });
  });

  it('aplicaA usa as regras sobre o perfil', () => {
    const r = Requisito.criar(dados());
    const perfil = { uf: 'MT', municipio: 'Poconé', atividades: [] } as const;
    expect(r.aplicaA({ ...perfil, tipoDePosse: 'arrendada' })).toBe(true);
    expect(r.aplicaA({ ...perfil, tipoDePosse: 'propria' })).toBe(false);
  });

  it('foto e restaurar são inversos', () => {
    const r = Requisito.criar(dados({ validadeEmDias: 30 }));
    r.alterarSituacao('inativo', 'adm-coop', t1);
    expect(Requisito.restaurar(r.foto()).foto()).toEqual(r.foto());
  });
});
