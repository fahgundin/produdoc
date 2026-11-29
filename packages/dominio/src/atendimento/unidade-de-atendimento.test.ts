import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import {
  distanciaEmLinhaRetaKm,
  indicarUnidades,
  TAMANHOS_MAXIMOS_DA_UNIDADE,
  UnidadeDeAtendimento,
  type ConsultaDeUnidades,
  type DadosDaUnidade,
  type PontoDeReferencia,
} from './unidade-de-atendimento';

const t0 = new Date('2026-11-28T12:00:00Z');
const t1 = new Date('2026-11-29T12:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

/** Dados fictícios: não são unidades reais (essas só entram com fonte e verificação humana). */
const dados = (extra: Partial<DadosDaUnidade> = {}): DadosDaUnidade => ({
  nome: 'Unidade de teste',
  instituicao: 'Órgão de teste',
  servicos: [{ requisitoId: 'caf', descricao: 'Emissão do CAF' }],
  municipiosAtendidos: ['pocone'],
  endereco: { logradouro: 'Rua de teste, 1', municipio: 'Poconé' },
  contatos: [{ tipo: 'telefone', valor: '(65) 0000-0000' }],
  atendimentoRemoto: false,
  fonte: 'https://www.gov.br/',
  ...extra,
});

const COORDS = {
  pocone: { latitude: -16.266, longitude: -56.6261 },
  livramento: { latitude: -15.772, longitude: -56.3432 },
  varzeaGrande: { latitude: -15.6458, longitude: -56.1322 },
  caceres: { latitude: -16.0764, longitude: -57.6818 },
};
const SEDE_DE_POCONE: PontoDeReferencia = {
  ...COORDS.pocone,
  descricao: 'sede municipal de Poconé',
  fonte: 'https://exemplo.org/sedes',
};

const nova = (extra: Partial<DadosDaUnidade> = {}, id = 'u1') =>
  UnidadeDeAtendimento.criar(id, dados(extra), { tipo: 'cadastro', por: 'adm-1' }, t0);

const publicada = (extra: Partial<DadosDaUnidade> = {}, id = 'u1') => {
  const u = nova(extra, id);
  u.publicar('adm-2', t1);
  return u;
};

const consulta = (
  extra: Partial<ConsultaDeUnidades> = {},
  comReferencia = true,
): ConsultaDeUnidades => ({
  requisitoId: 'caf',
  uf: 'MT',
  municipio: 'Poconé',
  municipioConfirmado: true,
  ...(comReferencia ? { referencia: SEDE_DE_POCONE } : {}),
  ...extra,
});

describe('UnidadeDeAtendimento', () => {
  it('nasce a verificar, com os municípios no nome oficial e a origem do cadastro', () => {
    const u = nova({ municipiosAtendidos: ['pocone', 'Poconé', 'varzea grande'] });
    const f = u.foto();
    expect(f.situacao).toBe('a-verificar');
    expect(f.municipiosAtendidos).toEqual(['Poconé', 'Várzea Grande']);
    expect(f.origem).toEqual({ tipo: 'cadastro', por: 'adm-1' });
    expect(f.verificacao).toBeUndefined();
    expect(f.criadaEm).toEqual(t0);
    expect(u.atende('Poconé')).toBe(true);
    expect(u.atende('Cuiabá')).toBe(false);
  });

  it('guarda agendamento e coordenadas só quando informados', () => {
    expect(nova().dados).not.toHaveProperty('agendamento');
    expect(nova().dados).not.toHaveProperty('coordenadas');
    const u = nova({ agendamento: ' Pelo telefone ', coordenadas: COORDS.pocone });
    expect(u.dados.agendamento).toBe('Pelo telefone');
    expect(u.dados.coordenadas).toEqual(COORDS.pocone);
  });

  it.each([
    [{ fonte: '' }, 'FONTE_OBRIGATORIA'],
    [{ fonte: 'gov.br' }, 'FONTE_INVALIDA'],
    [{ servicos: [] }, 'SERVICO_OBRIGATORIO'],
    [{ servicos: [{ requisitoId: 'caf', descricao: ' ' }] }, 'SERVICO_OBRIGATORIO'],
    [{ servicos: [{ requisitoId: ' ', descricao: 'x' }] }, 'REQUISITO_OBRIGATORIO'],
    [
      {
        servicos: [
          { requisitoId: 'caf', descricao: 'a' },
          { requisitoId: 'caf', descricao: 'b' },
        ],
      },
      'SERVICO_REPETIDO',
    ],
    [{ municipiosAtendidos: [] }, 'MUNICIPIOS_OBRIGATORIOS'],
    [{ municipiosAtendidos: ['Goiânia'] }, 'MUNICIPIO_INVALIDO'],
    [{ endereco: { logradouro: 'Rua', municipio: 'Goiânia' } }, 'MUNICIPIO_INVALIDO'],
    [{ endereco: { logradouro: ' ', municipio: 'Poconé' } }, 'ENDERECO_OBRIGATORIO'],
    [{ nome: ' ' }, 'NOME_INVALIDO'],
    [{ instituicao: '' }, 'INSTITUICAO_OBRIGATORIA'],
    [{ contatos: [{ tipo: 'pombo', valor: 'x' }] }, 'CONTATO_INVALIDO'],
    [{ contatos: [{ tipo: 'site', valor: ' ' }] }, 'CONTATO_INVALIDO'],
    [{ coordenadas: { latitude: 91, longitude: 0 } }, 'COORDENADAS_INVALIDAS'],
    [{ coordenadas: { latitude: Number.NaN, longitude: 0 } }, 'COORDENADAS_INVALIDAS'],
    [{ nome: 'x'.repeat(TAMANHOS_MAXIMOS_DA_UNIDADE.nome + 1) }, 'TEXTO_LONGO_DEMAIS'],
    [{ agendamento: 'x'.repeat(TAMANHOS_MAXIMOS_DA_UNIDADE.texto + 1) }, 'TEXTO_LONGO_DEMAIS'],
    [
      {
        contatos: Array.from({ length: TAMANHOS_MAXIMOS_DA_UNIDADE.contatos + 1 }, () => ({
          tipo: 'site' as const,
          valor: 'https://www.gov.br/',
        })),
      },
      'LISTA_LONGA_DEMAIS',
    ],
    [
      {
        servicos: Array.from({ length: TAMANHOS_MAXIMOS_DA_UNIDADE.servicos + 1 }, (_, i) => ({
          requisitoId: `r${i}`,
          descricao: 'x',
        })),
      },
      'LISTA_LONGA_DEMAIS',
    ],
  ])('recusa dados inválidos %#', (extra, codigo) => {
    expect(() => nova(extra as Partial<DadosDaUnidade>)).toThrow(erro(codigo));
  });

  it('origem de busca externa guarda o provedor e a data da consulta', () => {
    const u = UnidadeDeAtendimento.criar(
      'u1',
      dados(),
      { tipo: 'busca-externa', provedor: 'provedor de teste', consultadaEm: t0 },
      t1,
    );
    expect(u.foto().origem).toEqual({
      tipo: 'busca-externa',
      provedor: 'provedor de teste',
      consultadaEm: t0,
    });
    expect(u.situacao).toBe('a-verificar');
    expect(() =>
      UnidadeDeAtendimento.criar(
        'u1',
        dados(),
        { tipo: 'busca-externa', provedor: ' ', consultadaEm: t0 },
        t1,
      ),
    ).toThrow(erro('PROVEDOR_OBRIGATORIO'));
    expect(() =>
      UnidadeDeAtendimento.criar('u1', dados(), { tipo: 'cadastro', por: ' ' }, t1),
    ).toThrow(erro('REVISOR_OBRIGATORIO'));
    expect(() =>
      UnidadeDeAtendimento.criar(' ', dados(), { tipo: 'cadastro', por: 'a' }, t1),
    ).toThrow(erro('ID_OBRIGATORIO'));
  });

  it('publicar registra quem verificou e quando; só a unidade a verificar', () => {
    const u = publicada();
    expect(u.situacao).toBe('publicada');
    expect(u.foto().verificacao).toEqual({ por: 'adm-2', em: t1 });
    expect(u.foto().atualizadaEm).toEqual(t1);
    expect(() => u.publicar('adm-2', t1)).toThrow(erro('UNIDADE_NAO_ESTA_A_VERIFICAR'));
    expect(() => nova().publicar(' ', t1)).toThrow(erro('REVISOR_OBRIGATORIO'));
  });

  it('atualizar volta a unidade publicada para a verificar', () => {
    const u = publicada();
    u.atualizar(dados({ nome: 'Outro nome' }), 'adm-1', t1);
    expect(u.situacao).toBe('a-verificar');
    expect(u.dados.nome).toBe('Outro nome');
    expect(u.foto().verificacao).toBeUndefined();
    expect(u.foto().origem).toEqual({ tipo: 'cadastro', por: 'adm-1' });
    expect(() => u.atualizar(dados({ fonte: '' }), 'adm-1', t1)).toThrow(erro('FONTE_OBRIGATORIA'));
  });

  it('retirar exige motivo, guarda quem e quando, e trava a unidade', () => {
    const u = publicada();
    expect(() => u.retirar(' ', 'adm-2', t1)).toThrow(erro('MOTIVO_OBRIGATORIO'));
    expect(() => u.retirar('x'.repeat(501), 'adm-2', t1)).toThrow(erro('TEXTO_LONGO_DEMAIS'));
    u.retirar('Mudou de endereço', 'adm-2', t1);
    expect(u.situacao).toBe('retirada');
    expect(u.foto().retirada).toEqual({ por: 'adm-2', em: t1, motivo: 'Mudou de endereço' });
    expect(() => u.retirar('de novo', 'adm-2', t1)).toThrow(erro('UNIDADE_RETIRADA'));
    expect(() => u.atualizar(dados(), 'adm-1', t1)).toThrow(erro('UNIDADE_RETIRADA'));
    expect(() => u.publicar('adm-2', t1)).toThrow(erro('UNIDADE_NAO_ESTA_A_VERIFICAR'));
  });

  it('restaurar devolve a mesma foto, e a foto é cópia', () => {
    const u = publicada({ coordenadas: COORDS.pocone });
    const r = UnidadeDeAtendimento.restaurar(u.foto());
    expect(r.foto()).toEqual(u.foto());
    expect(r.foto()).not.toBe(u.foto());
  });

  it('mesmaQue compara nome sem acento e o município do endereço', () => {
    const u = nova({ nome: 'Escritório Local' });
    expect(u.mesmaQue({ nome: 'escritorio local', endereco: dados().endereco })).toBe(true);
    expect(
      u.mesmaQue({
        nome: 'Escritório Local',
        endereco: { logradouro: 'x', municipio: 'Cuiabá' },
      }),
    ).toBe(false);
  });
});

describe('distanciaEmLinhaRetaKm', () => {
  it('é zero no mesmo ponto e aproximada entre sedes conhecidas', () => {
    expect(distanciaEmLinhaRetaKm(COORDS.pocone, COORDS.pocone)).toBe(0);
    // Poconé → Várzea Grande: uns 85 km em linha reta.
    expect(distanciaEmLinhaRetaKm(COORDS.pocone, COORDS.varzeaGrande)).toBeGreaterThan(80);
    expect(distanciaEmLinhaRetaKm(COORDS.pocone, COORDS.varzeaGrande)).toBeLessThan(90);
  });
});

describe('indicarUnidades', () => {
  const ids = (r: ReturnType<typeof indicarUnidades>) =>
    r.tipo === 'unidades' ? r.opcoes.map((o) => o.unidade.id) : [];

  it('sem município, com município só dito pelo agricultor ou fora de MT, pede esclarecimento', () => {
    const unidades = [publicada()];
    expect(indicarUnidades(unidades, consulta({ municipio: ' ' }))).toEqual({
      tipo: 'municipio-necessario',
      motivo: 'ausente',
    });
    expect(indicarUnidades(unidades, consulta({ municipioConfirmado: false }))).toEqual({
      tipo: 'municipio-necessario',
      motivo: 'nao-confirmado',
    });
    expect(indicarUnidades(unidades, consulta({ municipio: 'Pocone do Sul' }))).toEqual({
      tipo: 'municipio-necessario',
      motivo: 'nao-reconhecido',
    });
    expect(indicarUnidades(unidades, consulta({ uf: 'GO' }))).toEqual({
      tipo: 'municipio-necessario',
      motivo: 'nao-reconhecido',
    });
  });

  it('unidade próxima que não presta o serviço não é indicada', () => {
    const perto = publicada(
      {
        servicos: [{ requisitoId: 'car', descricao: 'Inscrição no CAR' }],
        coordenadas: COORDS.pocone,
      },
      'perto',
    );
    expect(indicarUnidades([perto], consulta())).toEqual({ tipo: 'sem-unidade' });
  });

  it('só indica unidade publicada', () => {
    const rascunho = nova({}, 'a');
    const retirada = publicada({}, 'b');
    retirada.retirar('Fechou', 'adm', t1);
    expect(indicarUnidades([rascunho, retirada], consulta())).toEqual({ tipo: 'sem-unidade' });
  });

  it('prioriza quem atende o município, a que fica nele antes, e limita a poucas opções', () => {
    const r = indicarUnidades(
      [
        publicada(
          {
            nome: 'Longe mas atende',
            municipiosAtendidos: ['Poconé', 'Várzea Grande'],
            endereco: { logradouro: 'Rua', municipio: 'Várzea Grande' },
            coordenadas: COORDS.varzeaGrande,
          },
          'vg',
        ),
        publicada({ nome: 'No município' }, 'local'),
        publicada(
          {
            nome: 'Perto mas não atende',
            municipiosAtendidos: ['Nossa Senhora do Livramento'],
            endereco: { logradouro: 'Rua', municipio: 'Nossa Senhora do Livramento' },
            coordenadas: COORDS.livramento,
          },
          'livramento',
        ),
      ],
      consulta({ limite: 5 }),
    );
    expect(r).toMatchObject({ tipo: 'unidades', municipio: 'Poconé', haOpcaoLocal: true });
    expect(ids(r)).toEqual(['local', 'vg']);
    expect(r.tipo === 'unidades' && r.proximidade).toBe('parcial');
  });

  it('sem opção local, apresenta alternativas pela distância em linha reta à sede', () => {
    const fora = (
      id: string,
      municipio: string,
      coordenadas?: { latitude: number; longitude: number },
    ) =>
      publicada(
        {
          nome: `Unidade ${id}`,
          municipiosAtendidos: [municipio],
          endereco: { logradouro: 'Rua', municipio },
          ...(coordenadas ? { coordenadas } : {}),
        },
        id,
      );
    const r = indicarUnidades(
      [
        fora('sem-coordenadas', 'Sinop'),
        fora('caceres', 'Cáceres', COORDS.caceres),
        fora('livramento', 'Nossa Senhora do Livramento', COORDS.livramento),
        fora('vg', 'Várzea Grande', COORDS.varzeaGrande),
      ],
      consulta(),
    );
    expect(r).toMatchObject({
      tipo: 'unidades',
      haOpcaoLocal: false,
      proximidade: 'calculada',
      referencia: { descricao: 'sede municipal de Poconé', fonte: 'https://exemplo.org/sedes' },
    });
    expect(ids(r)).toEqual(['livramento', 'vg', 'caceres']);
    const primeira = r.tipo === 'unidades' ? r.opcoes[0]! : undefined;
    expect(primeira?.atendeOMunicipio).toBe(false);
    expect(primeira?.servico).toEqual({ requisitoId: 'caf', descricao: 'Emissão do CAF' });
    expect(primeira?.distancia).toEqual({
      km: Math.round(distanciaEmLinhaRetaKm(COORDS.pocone, COORDS.livramento)),
      tipo: 'linha-reta',
      referencia: 'sede municipal de Poconé',
    });
  });

  it('sem coordenadas ou sem referência, não calcula proximidade', () => {
    const unidades = [
      publicada({ nome: 'B' }, 'b'),
      publicada({ nome: 'A', coordenadas: COORDS.pocone }, 'a'),
    ];
    const semReferencia = indicarUnidades(unidades, consulta({}, false));
    expect(semReferencia).toMatchObject({ tipo: 'unidades', proximidade: 'nao-calculada' });
    expect(semReferencia).not.toHaveProperty('referencia');
    expect(ids(semReferencia)).toEqual(['a', 'b']);
    expect(
      semReferencia.tipo === 'unidades' && semReferencia.opcoes.every((o) => !o.distancia),
    ).toBe(true);
    const semCoordenadas = indicarUnidades([publicada({}, 'x')], consulta());
    expect(semCoordenadas).toMatchObject({ tipo: 'unidades', proximidade: 'nao-calculada' });
  });

  it('limite padrão de três opções', () => {
    const unidades = ['a', 'b', 'c', 'd'].map((id) => publicada({ nome: id }, id));
    expect(ids(indicarUnidades(unidades, consulta()))).toEqual(['a', 'b', 'c']);
    expect(ids(indicarUnidades(unidades, consulta({ limite: 0 })))).toEqual(['a']);
  });
});
