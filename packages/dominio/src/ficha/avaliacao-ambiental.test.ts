import { describe, expect, it } from 'vitest';
import { catalogoInicialDeMT } from '../checklist/catalogo-inicial';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import {
  RESULTADOS_DA_VERIFICACAO_AMBIENTAL,
  TAMANHOS_MAXIMOS_DA_AVALIACAO_AMBIENTAL,
  MAXIMO_DE_EVIDENCIAS,
  precisaNovaVerificacao,
  type EntradaDeVerificacaoAmbiental,
} from './avaliacao-ambiental';
import { FichaFamilia } from './ficha-familia';

const t0 = new Date('2026-11-28T12:00:00Z');
const t1 = new Date('2026-11-29T12:00:00Z');
const t2 = new Date('2026-11-30T12:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

const ficha = () => {
  const f = FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Ana Exemplo',
    telefone: '65999990001',
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'painel',
    agora: t0,
  });
  const { modelo, requisitos } = catalogoInicialDeMT(t0);
  f.montarChecklist(modelo, requisitos, t0);
  return f;
};

const comAvaliacao = (descricao = 'Sítio Boa Esperança, comunidade Exemplo') => {
  const f = ficha();
  const a = f.registrarAvaliacaoAmbiental({ id: 'av1', imovel: { descricao } }, 'tec-1', t0);
  return { f, a };
};

/** Consulta de embargo pelo CPF (reuso da #23): sem embargo, mas sem identificar o imóvel. */
type Extra = {
  [K in keyof EntradaDeVerificacaoAmbiental]?: EntradaDeVerificacaoAmbiental[K] | undefined;
};
const verificacao = (extra: Extra = {}) =>
  ({
    escopo: 'embargo-ibama',
    origem: 'consulta-automatizada',
    fonte: { nome: 'Base de embargos do Ibama de 2026-11-20', situacao: 'disponivel' },
    consultadoEm: t0,
    alcance: 'cpf-do-titular',
    resultado: 'sem-pendencia-identificada',
    limitacao: 'Consulta feita pelo CPF do titular: não identifica o imóvel',
    evidencias: [{ tipo: 'documento-da-ficha', itemId: 'consulta-embargo' }],
    ...extra,
  }) as EntradaDeVerificacaoAmbiental;

describe('avaliação ambiental por imóvel (#85)', () => {
  it('não existe selo de regularidade: só resultados por verificação', () => {
    expect(RESULTADOS_DA_VERIFICACAO_AMBIENTAL).toEqual([
      'nao-verificado',
      'inconclusivo',
      'pendencia-identificada',
      'sem-pendencia-identificada',
    ]);
  });

  it('registra a avaliação com id, imóvel explícito, autor e data, sem verificações', () => {
    const { f, a } = comAvaliacao();
    expect(a).toEqual({
      id: 'av1',
      imovel: { descricao: 'Sítio Boa Esperança, comunidade Exemplo' },
      registros: [],
      criadoPor: 'tec-1',
      criadoEm: t0,
      atualizadoEm: t0,
    });
    expect(f.avaliacoesAmbientais).toHaveLength(1);
  });

  it('exige o imóvel e recusa avaliar duas vezes o mesmo imóvel', () => {
    const f = ficha();
    expect(() =>
      f.registrarAvaliacaoAmbiental({ id: 'x', imovel: { descricao: '  ' } }, 'tec-1', t0),
    ).toThrow(erro('IMOVEL_OBRIGATORIO'));
    f.registrarAvaliacaoAmbiental(
      { id: 'a', imovel: { descricao: 'Sítio A', identificador: 'MT-123' } },
      'tec-1',
      t0,
    );
    expect(() =>
      f.registrarAvaliacaoAmbiental(
        { id: 'b', imovel: { descricao: ' sítio  a ', identificador: 'mt-123' } },
        'tec-1',
        t0,
      ),
    ).toThrow(erro('IMOVEL_JA_AVALIADO'));
    expect(() =>
      f.registrarAvaliacaoAmbiental({ id: 'c', imovel: { descricao: 'Sítio A' } }, ' ', t0),
    ).toThrow(erro('AUTOR_OBRIGATORIO'));
  });

  it('dois imóveis da mesma ficha têm avaliações independentes', () => {
    const f = ficha();
    f.registrarAvaliacaoAmbiental({ id: 'a', imovel: { descricao: 'Sítio A' } }, 'tec-1', t0);
    f.registrarAvaliacaoAmbiental({ id: 'b', imovel: { descricao: 'Sítio B' } }, 'tec-1', t0);
    f.registrarVerificacaoAmbiental(
      'a',
      verificacao({
        escopo: 'car-apresentado',
        origem: 'avaliacao-do-intermediario',
        alcance: 'imovel',
        limitacao: undefined,
        resultado: 'pendencia-identificada',
        proximaProvidencia: 'Orientar retificação do CAR',
        evidencias: [{ tipo: 'documento-da-ficha', itemId: 'car' }],
      }),
      'tec-1',
      t1,
    );
    const [a, b] = f.resumoDasAvaliacoesAmbientais();
    expect(a!.verificacoes.map((v) => v.atual.resultado)).toEqual(['pendencia-identificada']);
    expect(b!.verificacoes).toEqual([]);
  });

  it('mascara CPF digitado nos textos e no identificador', () => {
    const f = ficha();
    const a = f.registrarAvaliacaoAmbiental(
      { id: 'a', imovel: { descricao: 'Sítio do 529.982.247-25', identificador: '52998224725' } },
      'tec-1',
      t0,
    );
    expect(JSON.stringify(a)).not.toContain('529.982');
    expect(JSON.stringify(a)).not.toContain('52998224725');
    const r = f.registrarVerificacaoAmbiental(
      'a',
      verificacao({ limitacao: 'Consulta pelo CPF 529.982.247-25' }),
      'tec-1',
      t1,
    );
    expect(r.limitacao).toBe('Consulta pelo CPF ***.982.247-**');
  });

  it('consulta só por CPF exige a limitação escrita e o resumo a mostra', () => {
    const { f } = comAvaliacao();
    expect(() =>
      f.registrarVerificacaoAmbiental('av1', verificacao({ limitacao: ' ' }), 'tec-1', t1),
    ).toThrow(erro('LIMITACAO_OBRIGATORIA'));
    f.registrarVerificacaoAmbiental('av1', verificacao(), 'tec-1', t1);
    const v = f.resumoDasAvaliacoesAmbientais()[0]!.verificacoes[0]!;
    expect(v.atual).toMatchObject({
      resultado: 'sem-pendencia-identificada',
      alcance: 'cpf-do-titular',
      limitacao: 'Consulta feita pelo CPF do titular: não identifica o imóvel',
      evidencias: 1,
    });
    expect(v.precisaNovaVerificacao).toBe(false);
  });

  describe('o que não permite "sem pendência identificada"', () => {
    it.each([
      [
        'fonte indisponível',
        { fonte: { nome: 'Base do Ibama', situacao: 'indisponivel' } },
        'FONTE_NAO_PERMITE_CONCLUIR',
      ],
      [
        'fonte desatualizada',
        { fonte: { nome: 'Base do Ibama', situacao: 'desatualizada' } },
        'FONTE_NAO_PERMITE_CONCLUIR',
      ],
      ['só o relato do produtor', { origem: 'relato-do-produtor' }, 'RELATO_NAO_CONCLUI'],
      ['evidência ausente', { evidencias: [] }, 'EVIDENCIA_OBRIGATORIA'],
      ['data no futuro', { consultadoEm: t2 }, 'DATA_DA_CONSULTA_INVALIDA'],
      ['data inválida', { consultadoEm: new Date('x') }, 'DATA_DA_CONSULTA_INVALIDA'],
    ] as const)('%s', (_, extra, codigo) => {
      const { f } = comAvaliacao();
      expect(() =>
        f.registrarVerificacaoAmbiental('av1', verificacao(extra as Extra), 'tec-1', t1),
      ).toThrow(erro(codigo));
      expect(f.avaliacoesAmbientais[0]!.registros).toEqual([]);
    });
  });

  it('fonte indisponível: guarda o motivo, pede nova verificação e preserva a última conclusão como histórico', () => {
    const { f } = comAvaliacao();
    f.registrarVerificacaoAmbiental('av1', verificacao({ consultadoEm: t0 }), 'tec-1', t0);
    const semMotivo = verificacao({
      resultado: 'nao-verificado',
      fonte: { nome: 'Base do Ibama', situacao: 'indisponivel' },
      evidencias: [],
      proximaProvidencia: 'Consultar de novo quando a base for carregada',
    });
    expect(() => f.registrarVerificacaoAmbiental('av1', semMotivo, 'tec-1', t1)).toThrow(
      erro('MOTIVO_OBRIGATORIO'),
    );
    f.registrarVerificacaoAmbiental(
      'av1',
      { ...semMotivo, motivo: 'Base de embargos não carregada', consultadoEm: t1 },
      'tec-1',
      t1,
    );
    const a = f.avaliacoesAmbientais[0]!;
    expect(a.registros.map((r) => [r.versao, r.resultado])).toEqual([
      [1, 'sem-pendencia-identificada'],
      [2, 'nao-verificado'],
    ]);
    const v = f.resumoDasAvaliacoesAmbientais()[0]!.verificacoes[0]!;
    expect(v).toMatchObject({
      versoes: 2,
      precisaNovaVerificacao: true,
      atual: { versao: 2, resultado: 'nao-verificado', motivo: 'Base de embargos não carregada' },
      ultimaConclusiva: { versao: 1, resultado: 'sem-pendencia-identificada', consultadoEm: t0 },
    });
  });

  it('resultado inconclusivo pede motivo e próxima providência', () => {
    const { f } = comAvaliacao();
    const base = verificacao({
      escopo: 'car-apresentado',
      origem: 'relato-do-produtor',
      alcance: 'nao-identificado',
      resultado: 'inconclusivo',
      evidencias: [],
      limitacao: 'O produtor disse ter CAR, sem número nem recibo',
    });
    expect(() =>
      f.registrarVerificacaoAmbiental('av1', { ...base, motivo: 'Sem recibo' }, 'tec-1', t1),
    ).toThrow(erro('PROXIMA_PROVIDENCIA_OBRIGATORIA'));
    const r = f.registrarVerificacaoAmbiental(
      'av1',
      { ...base, motivo: 'Sem recibo', proximaProvidencia: 'Pedir o recibo do CAR' },
      'tec-1',
      t1,
    );
    expect(r).toMatchObject({ origem: 'relato-do-produtor', resultado: 'inconclusivo' });
    expect(precisaNovaVerificacao(r)).toBe(true);
  });

  it('nova consulta não apaga a anterior: cada uma é uma versão', () => {
    const { f } = comAvaliacao();
    f.registrarVerificacaoAmbiental(
      'av1',
      verificacao({ resultado: 'pendencia-identificada', proximaProvidencia: 'Ver o termo' }),
      'tec-1',
      t0,
    );
    f.registrarVerificacaoAmbiental('av1', verificacao({ consultadoEm: t1 }), 'tec-2', t1);
    const a = f.avaliacoesAmbientais[0]!;
    expect(a.registros).toHaveLength(2);
    expect(a.registros[0]).toMatchObject({
      resultado: 'pendencia-identificada',
      registradoPor: 'tec-1',
    });
    expect(a.registros[1]).toMatchObject({
      resultado: 'sem-pendencia-identificada',
      registradoPor: 'tec-2',
    });
    expect(a.atualizadoEm).toEqual(t1);
    const v = f.resumoDasAvaliacoesAmbientais()[0]!.verificacoes[0]!;
    expect(v.ultimaConclusiva).toBeUndefined();
    expect(v.atual.versao).toBe(2);
  });

  it('verificações de escopos diferentes ficam separadas no resumo; "outro" exige descrição', () => {
    const { f } = comAvaliacao();
    expect(() =>
      f.registrarVerificacaoAmbiental('av1', verificacao({ escopo: 'outro' }), 'tec-1', t1),
    ).toThrow(erro('DESCRICAO_DO_ESCOPO_OBRIGATORIA'));
    f.registrarVerificacaoAmbiental('av1', verificacao(), 'tec-1', t1);
    f.registrarVerificacaoAmbiental(
      'av1',
      verificacao({ escopo: 'outro', descricaoDoEscopo: 'Outorga de água' }),
      'tec-1',
      t1,
    );
    f.registrarVerificacaoAmbiental(
      'av1',
      verificacao({ escopo: 'outro', descricaoDoEscopo: ' outorga de  água' }),
      'tec-1',
      t1,
    );
    const vs = f.resumoDasAvaliacoesAmbientais()[0]!.verificacoes;
    expect(vs.map((v) => [v.escopo, v.versoes])).toEqual([
      ['embargo-ibama', 1],
      ['outro', 2],
    ]);
  });

  it('evidências: só itens da ficha ou referência interna, nunca link público', () => {
    const { f } = comAvaliacao();
    expect(() =>
      f.registrarVerificacaoAmbiental(
        'av1',
        verificacao({ evidencias: [{ tipo: 'documento-da-ficha', itemId: 'nao-existe' }] }),
        'tec-1',
        t1,
      ),
    ).toThrow(erro('EVIDENCIA_DESCONHECIDA'));
    expect(() =>
      f.registrarVerificacaoAmbiental(
        'av1',
        verificacao({
          evidencias: [{ tipo: 'referencia-interna', referencia: 'https://x.org/a.pdf' }],
        }),
        'tec-1',
        t1,
      ),
    ).toThrow(erro('EVIDENCIA_COM_LINK'));
    expect(() =>
      f.registrarVerificacaoAmbiental(
        'av1',
        verificacao({ evidencias: [{ tipo: 'referencia-interna', referencia: ' ' }] }),
        'tec-1',
        t1,
      ),
    ).toThrow(erro('EVIDENCIA_INVALIDA'));
    expect(() =>
      f.registrarVerificacaoAmbiental(
        'av1',
        verificacao({ evidencias: [{ tipo: 'foto' } as never] }),
        'tec-1',
        t1,
      ),
    ).toThrow(erro('EVIDENCIA_INVALIDA'));
    expect(() =>
      f.registrarVerificacaoAmbiental(
        'av1',
        verificacao({
          evidencias: Array.from({ length: MAXIMO_DE_EVIDENCIAS + 1 }, () => ({
            tipo: 'referencia-interna' as const,
            referencia: 'Protocolo 1',
          })),
        }),
        'tec-1',
        t1,
      ),
    ).toThrow(erro('EVIDENCIAS_DEMAIS'));
    const r = f.registrarVerificacaoAmbiental(
      'av1',
      verificacao({
        evidencias: [{ tipo: 'referencia-interna', referencia: 'Recibo SEMA nº 123' }],
      }),
      'tec-1',
      t1,
    );
    expect(r.evidencias).toEqual([
      { tipo: 'referencia-interna', referencia: 'Recibo SEMA nº 123' },
    ]);
  });

  it('pendência pode apontar uma ação de regularização (#57) da própria ficha', () => {
    const { f } = comAvaliacao();
    const pendencia = verificacao({
      escopo: 'car-apresentado',
      origem: 'avaliacao-do-intermediario',
      alcance: 'imovel',
      limitacao: undefined,
      resultado: 'pendencia-identificada',
      proximaProvidencia: 'Retificar o CAR',
    });
    expect(() =>
      f.registrarVerificacaoAmbiental('av1', { ...pendencia, acaoId: 'x' }, 'tec-1', t1),
    ).toThrow(erro('ACAO_DESCONHECIDA'));
    const acao = f.criarAcao(
      {
        id: 'ac1',
        itemId: 'car',
        descricao: 'Retificar o CAR',
        responsavelId: 'tec-1',
        proximoPasso: 'Agendar com a família',
      },
      'tec-1',
      t1,
    );
    const r = f.registrarVerificacaoAmbiental(
      'av1',
      { ...pendencia, acaoId: acao.id },
      'tec-1',
      t1,
    );
    expect(r.acaoId).toBe('ac1');
    expect(f.resumoDasAvaliacoesAmbientais()[0]!.verificacoes[0]!.atual.acaoId).toBe('ac1');
  });

  it.each([
    ['escopo', { escopo: 'x' }, 'ESCOPO_INVALIDO'],
    ['origem', { origem: 'x' }, 'ORIGEM_INVALIDA'],
    ['resultado', { resultado: 'regular' }, 'RESULTADO_INVALIDO'],
    ['alcance', { alcance: 'x' }, 'ALCANCE_INVALIDO'],
    ['situação da fonte', { fonte: { nome: 'a', situacao: 'x' } }, 'FONTE_INVALIDA'],
    ['fonte sem nome', { fonte: { nome: ' ', situacao: 'disponivel' } }, 'FONTE_OBRIGATORIA'],
    [
      'texto longo',
      { motivo: 'a'.repeat(TAMANHOS_MAXIMOS_DA_AVALIACAO_AMBIENTAL.motivo + 1) },
      'TEXTO_LONGO_DEMAIS',
    ],
  ])('recusa %s inválido', (_, extra, codigo) => {
    const { f } = comAvaliacao();
    expect(() =>
      f.registrarVerificacaoAmbiental('av1', verificacao(extra as Extra), 'tec-1', t1),
    ).toThrow(erro(codigo));
  });

  it('avaliação inexistente', () => {
    const f = ficha();
    expect(() => f.registrarVerificacaoAmbiental('x', verificacao(), 'tec-1', t1)).toThrow(
      erro('AVALIACAO_AMBIENTAL_NAO_ENCONTRADA'),
    );
    expect(() => f.avaliacaoAmbiental('x')).toThrow(erro('AVALIACAO_AMBIENTAL_NAO_ENCONTRADA'));
  });

  it('independência: conferir documento não muda a avaliação, e a avaliação não confere documento', () => {
    const { f } = comAvaliacao();
    f.registrarVerificacaoAmbiental(
      'av1',
      verificacao({ resultado: 'pendencia-identificada', proximaProvidencia: 'Ver o termo' }),
      'tec-1',
      t1,
    );
    const antes = f.avaliacaoAmbiental('av1');
    const documentosAntes = f.documentos;
    const etapaAntes = f.etapa;
    expect(documentosAntes.find((d) => d.tipo === 'consulta-embargo')?.situacao).toBe('pendente');
    f.registrarVerificacaoAmbiental('av1', verificacao({ consultadoEm: t1 }), 'tec-1', t1);
    expect(f.documentos).toEqual(documentosAntes);
    expect(f.etapa).toBe(etapaAntes);
    f.atualizarDocumento('car', 'conferido', t2, undefined, 'tec-1');
    f.atualizarDocumento('consulta-embargo', 'irregular', t2, 'Termo ativo', 'tec-1');
    expect(f.avaliacaoAmbiental('av1').registros).toHaveLength(2);
    expect(f.avaliacaoAmbiental('av1').registros[0]).toEqual(antes.registros[0]);
  });

  it('a foto preserva as avaliações e restaurar devolve iguais, sem compartilhar referência', () => {
    const { f } = comAvaliacao();
    f.registrarVerificacaoAmbiental('av1', verificacao(), 'tec-1', t1);
    const foto = f.foto();
    const restaurada = FichaFamilia.restaurar(foto);
    expect(restaurada.avaliacoesAmbientais).toEqual(f.avaliacoesAmbientais);
    (foto.avaliacoesAmbientais![0]!.imovel as { descricao: string }).descricao = 'mudou';
    expect(restaurada.avaliacoesAmbientais[0]!.imovel.descricao).not.toBe('mudou');
    expect(ficha().foto().avaliacoesAmbientais).toBeUndefined();
    expect(FichaFamilia.restaurar(ficha().foto()).avaliacoesAmbientais).toEqual([]);
  });
});
