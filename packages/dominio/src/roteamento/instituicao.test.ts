import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import {
  codigoDeConviteDe,
  codigoDeConviteNaFala,
  Instituicao,
  type DadosDaInstituicao,
} from './instituicao';

const t0 = new Date('2026-11-29T12:00:00Z');
const t1 = new Date('2026-11-29T13:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

const dados = (mudancas: Partial<DadosDaInstituicao> = {}): DadosDaInstituicao => ({
  nome: '  Cooperativa   Exemplo de Poconé ',
  tipo: 'cooperativa-de-credito',
  municipios: ['pocone', 'Cáceres', 'Poconé'],
  apelidos: ['Coop Exemplo', 'coop exemplo', 'a cooperativa'],
  intermediarios: [{ nome: 'Técnico Exemplo', apelidos: ['seu Exemplo'], usuarioId: ' tec-1 ' }],
  ...mudancas,
});

describe('Instituicao', () => {
  it('guarda o nome oficial dos municípios, sem repetir, e apelidos sem duplicar', () => {
    const i = Instituicao.criar('coop-1', dados(), 'PD-AB12CD', t0);
    expect(i.foto()).toEqual({
      id: 'coop-1',
      nome: 'Cooperativa Exemplo de Poconé',
      tipo: 'cooperativa-de-credito',
      municipios: ['Poconé', 'Cáceres'],
      apelidos: ['Coop Exemplo', 'a cooperativa'],
      intermediarios: [{ nome: 'Técnico Exemplo', apelidos: ['seu Exemplo'], usuarioId: 'tec-1' }],
      codigoDeConvite: 'PD-AB12CD',
      criadaEm: t0,
      atualizadaEm: t0,
    });
  });

  it('recusa município fora de MT, tipo desconhecido e apelido curto demais', () => {
    expect(() => Instituicao.criar('c', dados({ municipios: ['Goiânia'] }), 'PD-AAAA', t0)).toThrow(
      erro('MUNICIPIO_INVALIDO'),
    );
    expect(() => Instituicao.criar('c', dados({ tipo: 'clube' as never }), 'PD-AAAA', t0)).toThrow(
      erro('TIPO_INVALIDO'),
    );
    expect(() => Instituicao.criar('c', dados({ apelidos: ['ab'] }), 'PD-AAAA', t0)).toThrow(
      erro('APELIDO_INVALIDO'),
    );
    expect(() => Instituicao.criar('c', dados({ nome: 'x' }), 'PD-AAAA', t0)).toThrow(
      erro('NOME_INVALIDO'),
    );
    expect(() =>
      Instituicao.criar(
        'c',
        dados({ intermediarios: [{ nome: ' ', apelidos: [] }] }),
        'PD-AAAA',
        t0,
      ),
    ).toThrow(erro('NOME_DO_INTERMEDIARIO_INVALIDO'));
  });

  it('recusa listas grandes demais, id vazio e código fora do formato', () => {
    const muitos = Array.from({ length: 21 }, (_, n) => `apelido ${n}`);
    expect(() => Instituicao.criar('c', dados({ apelidos: muitos }), 'PD-AAAA', t0)).toThrow(
      erro('APELIDOS_DEMAIS'),
    );
    const pessoas = Array.from({ length: 51 }, (_, n) => ({ nome: `Pessoa ${n}`, apelidos: [] }));
    expect(() => Instituicao.criar('c', dados({ intermediarios: pessoas }), 'PD-AAAA', t0)).toThrow(
      erro('INTERMEDIARIOS_DEMAIS'),
    );
    expect(() => Instituicao.criar(' ', dados(), 'PD-AAAA', t0)).toThrow(
      erro('INSTITUICAO_OBRIGATORIA'),
    );
    expect(() => Instituicao.criar('c', dados(), 'XX-1', t0)).toThrow(erro('CODIGO_INVALIDO'));
  });

  it('alterar troca os dados e mantém o código do QR já impresso', () => {
    const i = Instituicao.criar('coop-1', dados(), 'PD-AB12CD', t0);
    i.alterar(dados({ nome: 'Novo Nome', municipios: ['Sinop'], intermediarios: [] }), t1);
    expect(i.nome).toBe('Novo Nome');
    expect(i.municipios).toEqual(['Sinop']);
    expect(i.intermediarios).toEqual([]);
    expect(i.codigoDeConvite).toBe('PD-AB12CD');
    expect(i.atualizadaEm).toEqual(t1);
    expect(i.atendeEm('SINOP')).toBe(true);
    expect(i.atendeEm('Poconé')).toBe(false);
    expect(i.atendeEm('Goiânia')).toBe(false);
  });

  it('restaurar devolve uma cópia independente da foto', () => {
    const foto = Instituicao.criar('coop-1', dados(), 'PD-AB12CD', t0).foto();
    const i = Instituicao.restaurar(foto);
    foto.apelidos.push('outro');
    expect(i.apelidos).toEqual(['Coop Exemplo', 'a cooperativa']);
    expect(i.tipo).toBe('cooperativa-de-credito');
    expect(i.foto()).toEqual({ ...foto, apelidos: ['Coop Exemplo', 'a cooperativa'] });
  });
});

describe('código de convite', () => {
  it('nasce de um id aleatório, em maiúsculas e com prefixo', () => {
    expect(codigoDeConviteDe('3f2a9c1e-77b0-4d1a-9e2f-8c5a1b2c3d4e')).toBe('PD-2C3D4E');
    expect(codigoDeConviteDe('id-7')).toBe('PD-0ID7');
    expect(() => codigoDeConviteDe('---')).not.toThrow();
  });

  it('é achado na mensagem do QR, com ou sem hífen', () => {
    expect(codigoDeConviteNaFala('Quero me cadastrar. Código de convite: PD-7K2Q9X')).toBe(
      'PD-7K2Q9X',
    );
    expect(codigoDeConviteNaFala('meu codigo é pd7k2q9x')).toBe('PD-7K2Q9X');
    expect(codigoDeConviteNaFala('moro em Poconé')).toBeUndefined();
  });
});
