import { describe, expect, it } from 'vitest';
import { catalogoInicialDeMT } from '../checklist/catalogo-inicial';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import {
  deQuemDepende,
  ESTADOS_DA_ACAO,
  TAMANHOS_MAXIMOS_DA_ACAO,
  TRANSICOES_DA_ACAO,
  type EntradaDeAcao,
  type EstadoDaAcao,
} from './acao-de-regularizacao';
import { FichaFamilia } from './ficha-familia';

const t0 = new Date('2026-11-28T12:00:00Z');
const t1 = new Date('2026-11-29T12:00:00Z');
const t2 = new Date('2026-11-30T12:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

/** Ficha com o checklist inicial de MT e o CAR irregular. */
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
  f.atualizarDocumento('car', 'irregular', t0, 'CAR com pendência', 'tec-1');
  return f;
};

const entrada = (extra: Partial<EntradaDeAcao> = {}): EntradaDeAcao => ({
  id: 'a1',
  itemId: 'car',
  descricao: 'Acompanhar a pendência do CAR',
  responsavelId: 'tec-1',
  proximoPasso: 'Reunir o que foi pedido',
  ...extra,
});

const comAcao = (extra: Partial<EntradaDeAcao> = {}) => {
  const f = ficha();
  f.criarAcao(entrada(extra), 'tec-1', t1);
  return f;
};

/** Leva a ação `a1` de "a iniciar" até o estado pedido. */
const noEstado = (estado: EstadoDaAcao) => {
  const f = comAcao();
  if (estado !== 'a-iniciar') {
    f.mudarEstadoDaAcao('a1', estado, 'tec-1', t1, 'Evidência fictícia');
  }
  return f;
};

describe('ações de regularização (#57)', () => {
  describe('criação vinculada a uma pendência', () => {
    it('nasce "a iniciar", dependendo da instituição, sem os campos opcionais', () => {
      const f = comAcao();
      expect(f.acoes).toEqual([
        {
          id: 'a1',
          itemId: 'car',
          descricao: 'Acompanhar a pendência do CAR',
          responsavelId: 'tec-1',
          proximoPasso: 'Reunir o que foi pedido',
          dependeDe: 'instituicao',
          estado: 'a-iniciar',
          criadaEm: t1,
          atualizadaEm: t1,
        },
      ]);
      expect(f.atualizadaEm).toEqual(t1);
    });

    it('guarda órgão, protocolo e datas quando informados, sem espaços sobrando', () => {
      const f = comAcao({
        descricao: '  Acompanhar o protocolo  ',
        dependeDe: 'familia',
        acompanharEm: '2026-12-15',
        orgao: ' Órgão fictício ',
        protocolo: ' 12345/2026 ',
        dataDoProtocolo: '2026-11-20',
      });
      expect(f.acoes[0]).toMatchObject({
        descricao: 'Acompanhar o protocolo',
        dependeDe: 'familia',
        acompanharEm: '2026-12-15',
        orgao: 'Órgão fictício',
        protocolo: '12345/2026',
        dataDoProtocolo: '2026-11-20',
      });
    });

    it('opcional em branco fica ausente', () => {
      const f = comAcao({ orgao: '  ', protocolo: '', acompanharEm: '', dataDoProtocolo: ' ' });
      expect(Object.keys(f.acoes[0]!)).not.toEqual(
        expect.arrayContaining(['orgao', 'protocolo', 'acompanharEm', 'dataDoProtocolo']),
      );
    });

    it('registra a criação na linha do tempo, com o autor', () => {
      expect(comAcao().eventos.at(-1)).toEqual({
        tipo: 'acao-criada',
        em: t1,
        autor: 'tec-1',
        acaoId: 'a1',
        itemId: 'car',
        descricao: 'Acompanhar a pendência do CAR',
      });
    });

    it.each(['pendente', 'enviado', 'irregular'] as const)('aceita item %s', (situacao) => {
      const f = ficha();
      f.atualizarDocumento('caf', situacao, t0, 'Observação', 'tec-1');
      f.criarAcao(entrada({ itemId: 'caf' }), 'tec-1', t1);
      expect(f.acoes).toHaveLength(1);
    });

    it('recusa item que não existe, dispensado ou já conferido', () => {
      const f = ficha();
      f.dispensarItem('caf', 'Não se aplica', t0, 'tec-1');
      f.atualizarDocumento('cpf', 'conferido', t0, undefined, 'tec-1');
      const criar = (itemId: string) => () => f.criarAcao(entrada({ itemId }), 'tec-1', t1);
      expect(criar('nao-existe')).toThrow(erro('ITEM_NAO_ENCONTRADO'));
      expect(criar('caf')).toThrow(erro('ITEM_DISPENSADO'));
      expect(criar('cpf')).toThrow(erro('ITEM_SEM_PENDENCIA'));
      expect(f.acoes).toEqual([]);
    });

    it.each([
      [{ descricao: ' ' }, 'DESCRICAO_OBRIGATORIA'],
      [{ responsavelId: ' ' }, 'RESPONSAVEL_OBRIGATORIO'],
      [{ proximoPasso: '' }, 'PROXIMO_PASSO_OBRIGATORIO'],
      [{ dependeDe: 'ninguem' as never }, 'DEPENDENCIA_INVALIDA'],
      [{ acompanharEm: '15/12/2026' }, 'DATA_INVALIDA'],
      [{ acompanharEm: '2026-02-30' }, 'DATA_INVALIDA'],
      [{ dataDoProtocolo: '2026-13-01' }, 'DATA_INVALIDA'],
      [{ descricao: 'a'.repeat(501) }, 'TEXTO_LONGO_DEMAIS'],
      [{ proximoPasso: 'a'.repeat(501) }, 'TEXTO_LONGO_DEMAIS'],
      [{ orgao: 'a'.repeat(201) }, 'TEXTO_LONGO_DEMAIS'],
      [{ protocolo: '1'.repeat(101) }, 'TEXTO_LONGO_DEMAIS'],
    ])('recusa %o', (extra, codigo) => {
      expect(() => comAcao(extra)).toThrow(erro(codigo));
    });

    it('aceita texto no limite de cada campo', () => {
      const f = comAcao({
        descricao: 'a'.repeat(TAMANHOS_MAXIMOS_DA_ACAO.descricao),
        orgao: 'b'.repeat(TAMANHOS_MAXIMOS_DA_ACAO.orgao),
      });
      expect(f.acoes[0]?.descricao).toHaveLength(500);
    });

    it('exige autor', () => {
      expect(() => ficha().criarAcao(entrada(), ' ', t1)).toThrow(erro('AUTOR_OBRIGATORIO'));
    });

    it('permite mais de uma ação na mesma pendência', () => {
      const f = comAcao();
      f.criarAcao(entrada({ id: 'a2' }), 'tec-1', t2);
      expect(f.acoes.map((a) => a.id)).toEqual(['a1', 'a2']);
    });
  });

  describe('LGPD: CPF em texto livre', () => {
    it('é mascarado na descrição, no próximo passo, no órgão e na justificativa', () => {
      const f = comAcao({
        descricao: 'CPF 529.982.247-25 divergente',
        proximoPasso: 'Conferir 52998224725',
        orgao: 'Posto 11111111111',
      });
      f.mudarEstadoDaAcao('a1', 'concluida', 'tec-1', t2, 'Corrigido o CPF 52998224725');
      const tudo = JSON.stringify([f.acoes, f.eventos]);
      expect(tudo).not.toContain('52998224725');
      expect(tudo).not.toContain('529.982.247-25');
      expect(tudo).not.toContain('11111111111');
      expect(f.acoes[0]?.descricao).toBe('CPF ***.982.247-** divergente');
    });

    it.each([
      ['52998224725', '***.982.247-**'],
      ['529.982.247-25', '***.982.247-**'],
      ['123.456.789-00', '***.456.789-**'],
    ])('mascara o CPF %s digitado no protocolo', (protocolo, esperado) => {
      expect(comAcao({ protocolo }).acoes[0]?.protocolo).toBe(esperado);
    });

    it.each(['12345678900', '02005.001234/2026-11', '2026/000123'])(
      'não estraga o número de protocolo %s',
      (protocolo) => {
        expect(comAcao({ protocolo }).acoes[0]?.protocolo).toBe(protocolo);
      },
    );

    describe('o tamanho gravado nunca passa do limite, mesmo depois da máscara (11 → 14)', () => {
      const CPF = '52998224725';
      const LIMITE = TAMANHOS_MAXIMOS_DA_ACAO;
      /** Texto do tamanho pedido com o CPF no fim: o "a" preenche o resto. */
      const comCpf = (tamanho: number) => 'a'.repeat(tamanho - CPF.length) + CPF;

      it.each([
        ['descricao', LIMITE.descricao],
        ['proximoPasso', LIMITE.proximoPasso],
        ['orgao', LIMITE.orgao],
        ['protocolo', LIMITE.protocolo],
      ] as const)('%s: recusa o que passaria de %i depois de mascarar', (campo, limite) => {
        const criar = (tamanho: number) => () =>
          comAcao({ [campo]: comCpf(tamanho) } as Partial<EntradaDeAcao>);
        // 3 caracteres de folga: 11 viram 14.
        expect(criar(limite)).toThrow(erro('TEXTO_LONGO_DEMAIS'));
        expect(criar(limite - 2)).toThrow(erro('TEXTO_LONGO_DEMAIS'));
        const gravado = comAcao({ [campo]: comCpf(limite - 3) } as Partial<EntradaDeAcao>)
          .acoes[0]!;
        expect(gravado[campo]).toHaveLength(limite);
        expect(gravado[campo]).not.toContain(CPF);
      });

      it('na alteração, nada é gravado nem registrado', () => {
        const f = comAcao();
        const antes = f.eventos.length;
        expect(() =>
          f.alterarAcao('a1', { descricao: comCpf(LIMITE.descricao) }, 'tec-1', t2),
        ).toThrow(erro('TEXTO_LONGO_DEMAIS'));
        expect(f.acoes[0]?.descricao).toBe(entrada().descricao);
        expect(f.eventos).toHaveLength(antes);
      });

      it('na justificativa da conclusão, nada é gravado', () => {
        const f = comAcao();
        const concluir = (tamanho: number) => () =>
          f.mudarEstadoDaAcao('a1', 'concluida', 'tec-1', t2, comCpf(tamanho));
        expect(concluir(LIMITE.justificativa)).toThrow(erro('TEXTO_LONGO_DEMAIS'));
        expect(f.acoes[0]?.estado).toBe('a-iniciar');
        concluir(LIMITE.justificativa - 3)();
        expect(f.acoes[0]?.conclusao?.justificativa).toHaveLength(LIMITE.justificativa);
      });

      it('com a ação gravada no limite, ela continua editável', () => {
        const f = comAcao({ descricao: comCpf(LIMITE.descricao - 3) });
        const gravada = f.acoes[0]!.descricao;
        expect(gravada).toHaveLength(LIMITE.descricao);
        // O que o painel reenvia ao editar é o texto já gravado.
        expect(() =>
          f.alterarAcao('a1', { descricao: gravada, proximoPasso: 'Outro' }, 'tec-1', t2),
        ).not.toThrow();
      });
    });
  });

  describe('alteração', () => {
    it('muda os campos e guarda de/para na linha do tempo', () => {
      const f = comAcao({ orgao: 'Órgão A' });
      f.alterarAcao(
        'a1',
        {
          proximoPasso: 'Protocolar o pedido',
          responsavelId: 'tec-2',
          dependeDe: 'familia',
          orgao: null,
          protocolo: 'P-1',
          acompanharEm: '2026-12-10',
          dataDoProtocolo: '2026-11-29',
          descricao: 'Nova descrição',
        },
        'adm-1',
        t2,
      );
      expect(f.acoes[0]).toMatchObject({
        proximoPasso: 'Protocolar o pedido',
        responsavelId: 'tec-2',
        dependeDe: 'familia',
        protocolo: 'P-1',
        atualizadaEm: t2,
        criadaEm: t1,
      });
      expect(f.acoes[0]).not.toHaveProperty('orgao');
      expect(f.eventos.at(-1)).toEqual({
        tipo: 'acao-alterada',
        em: t2,
        autor: 'adm-1',
        acaoId: 'a1',
        itemId: 'car',
        alteracoes: [
          { campo: 'descricao', de: 'Acompanhar a pendência do CAR', para: 'Nova descrição' },
          { campo: 'responsavelId', de: 'tec-1', para: 'tec-2' },
          { campo: 'proximoPasso', de: 'Reunir o que foi pedido', para: 'Protocolar o pedido' },
          { campo: 'dependeDe', de: 'instituicao', para: 'familia' },
          { campo: 'acompanharEm', de: null, para: '2026-12-10' },
          { campo: 'orgao', de: 'Órgão A', para: null },
          { campo: 'protocolo', de: null, para: 'P-1' },
          { campo: 'dataDoProtocolo', de: null, para: '2026-11-29' },
        ],
      });
      expect(f.atualizadaEm).toEqual(t2);
    });

    it('o que não foi enviado continua igual', () => {
      const f = comAcao({ orgao: 'Órgão A' });
      f.alterarAcao('a1', { proximoPasso: 'Outro' }, 'tec-1', t2);
      expect(f.acoes[0]).toMatchObject({ orgao: 'Órgão A', descricao: entrada().descricao });
    });

    it('sem mudança, não registra nada', () => {
      const f = comAcao();
      const antes = f.eventos.length;
      f.alterarAcao('a1', { proximoPasso: ' Reunir o que foi pedido ' }, 'tec-1', t2);
      expect(f.eventos).toHaveLength(antes);
      expect(f.atualizadaEm).toEqual(t1);
    });

    it('recusa esvaziar campo obrigatório, ação inexistente e autor vazio', () => {
      const f = comAcao();
      expect(() => f.alterarAcao('a1', { descricao: ' ' }, 'tec-1', t2)).toThrow(
        erro('DESCRICAO_OBRIGATORIA'),
      );
      expect(() => f.alterarAcao('x', { descricao: 'y' }, 'tec-1', t2)).toThrow(
        erro('ACAO_NAO_ENCONTRADA'),
      );
      expect(() => f.alterarAcao('a1', { descricao: 'y' }, '', t2)).toThrow(
        erro('AUTOR_OBRIGATORIO'),
      );
    });

    it('ação concluída só muda depois de reaberta', () => {
      const f = noEstado('concluida');
      expect(() => f.alterarAcao('a1', { protocolo: 'P-2' }, 'tec-1', t2)).toThrow(
        erro('ACAO_CONCLUIDA'),
      );
    });
  });

  describe('estados e transições', () => {
    const permitidas: [EstadoDaAcao, EstadoDaAcao][] = [
      ['a-iniciar', 'em-andamento'],
      ['a-iniciar', 'aguardando-orgao'],
      ['a-iniciar', 'concluida'],
      ['em-andamento', 'aguardando-orgao'],
      ['em-andamento', 'concluida'],
      ['aguardando-orgao', 'em-andamento'],
      ['aguardando-orgao', 'concluida'],
      ['concluida', 'em-andamento'],
      ['concluida', 'aguardando-orgao'],
    ];

    it('a tabela de transições é exatamente a esperada', () => {
      const daTabela = ESTADOS_DA_ACAO.flatMap((de) =>
        TRANSICOES_DA_ACAO[de].map((para) => `${de}>${para}`),
      );
      expect(daTabela.sort()).toEqual(permitidas.map(([de, para]) => `${de}>${para}`).sort());
    });

    it.each(permitidas)('de %s para %s fica registrada', (de, para) => {
      const f = noEstado(de);
      f.mudarEstadoDaAcao('a1', para, 'tec-2', t2, 'Motivo fictício');
      expect(f.acoes[0]?.estado).toBe(para);
      expect(f.eventos.at(-1)).toEqual({
        tipo: 'estado-da-acao-alterado',
        em: t2,
        autor: 'tec-2',
        acaoId: 'a1',
        itemId: 'car',
        de,
        para,
        justificativa: 'Motivo fictício',
      });
    });

    const proibidas = ESTADOS_DA_ACAO.flatMap((de) =>
      ESTADOS_DA_ACAO.filter((para) => !permitidas.some(([a, b]) => a === de && b === para)).map(
        (para) => [de, para] as const,
      ),
    );

    it.each(proibidas)('recusa de %s para %s', (de, para) => {
      const f = noEstado(de);
      const antes = f.eventos.length;
      expect(() => f.mudarEstadoDaAcao('a1', para, 'tec-1', t2, 'x')).toThrow(
        erro('TRANSICAO_INVALIDA'),
      );
      expect(f.eventos).toHaveLength(antes);
    });

    it('fora da conclusão a justificativa é opcional', () => {
      const f = comAcao();
      f.mudarEstadoDaAcao('a1', 'em-andamento', 'tec-1', t2, '  ');
      expect(f.eventos.at(-1)).not.toHaveProperty('justificativa');
    });

    it('recusa ação inexistente e justificativa longa demais', () => {
      const f = comAcao();
      expect(() => f.mudarEstadoDaAcao('x', 'em-andamento', 'tec-1', t2)).toThrow(
        erro('ACAO_NAO_ENCONTRADA'),
      );
      expect(() => f.mudarEstadoDaAcao('a1', 'concluida', 'tec-1', t2, 'a'.repeat(1001))).toThrow(
        erro('TEXTO_LONGO_DEMAIS'),
      );
    });
  });

  describe('conclusão e reabertura', () => {
    it.each([undefined, '', '   '])('exige justificativa ou evidência (%o)', (justificativa) => {
      const f = comAcao();
      expect(() => f.mudarEstadoDaAcao('a1', 'concluida', 'tec-1', t2, justificativa)).toThrow(
        erro('JUSTIFICATIVA_OBRIGATORIA'),
      );
      expect(f.acoes[0]?.estado).toBe('a-iniciar');
    });

    it('exige autor', () => {
      const f = comAcao();
      expect(() => f.mudarEstadoDaAcao('a1', 'concluida', ' ', t2, 'feito')).toThrow(
        erro('AUTOR_OBRIGATORIO'),
      );
    });

    it('guarda quem concluiu, quando e com qual justificativa', () => {
      const f = comAcao();
      f.mudarEstadoDaAcao('a1', 'concluida', 'tec-2', t2, ' Comprovante recebido ');
      expect(f.acoes[0]?.conclusao).toEqual({
        justificativa: 'Comprovante recebido',
        por: 'tec-2',
        em: t2,
      });
    });

    it('reabrir tira a conclusão da ação, mas o histórico guarda tudo', () => {
      const f = comAcao();
      f.mudarEstadoDaAcao('a1', 'concluida', 'tec-1', t1, 'Primeira conclusão');
      f.mudarEstadoDaAcao('a1', 'em-andamento', 'adm-1', t2, 'Voltou a pendência');
      expect(f.acoes[0]).not.toHaveProperty('conclusao');
      f.mudarEstadoDaAcao('a1', 'concluida', 'tec-1', t2, 'Segunda conclusão');
      expect(
        f.eventos.flatMap((e) =>
          e.tipo === 'estado-da-acao-alterado' ? [[e.de, e.para, e.autor, e.justificativa]] : [],
        ),
      ).toEqual([
        ['a-iniciar', 'concluida', 'tec-1', 'Primeira conclusão'],
        ['concluida', 'em-andamento', 'adm-1', 'Voltou a pendência'],
        ['em-andamento', 'concluida', 'tec-1', 'Segunda conclusão'],
      ]);
      expect(f.acoes[0]?.conclusao?.justificativa).toBe('Segunda conclusão');
    });
  });

  describe('independência entre a ação e o documento', () => {
    it('concluir a ação não confere o documento, não muda a prontidão nem a etapa', () => {
      const f = comAcao();
      const antes = {
        item: f.checklist.item('car'),
        prontidao: f.checklist.prontidao(),
        progresso: f.progresso(),
        passo: f.proximoPasso(),
        etapa: f.etapa,
        historico: [...f.checklist.historico],
      };
      f.mudarEstadoDaAcao('a1', 'concluida', 'tec-1', t2, 'Órgão respondeu');
      expect(f.checklist.item('car')).toEqual(antes.item);
      expect(f.checklist.item('car')?.situacao).toBe('irregular');
      expect(f.checklist.prontidao()).toEqual(antes.prontidao);
      expect(f.progresso()).toBe(antes.progresso);
      expect(f.proximoPasso()).toEqual(antes.passo);
      expect(f.etapa).toBe(antes.etapa);
      expect(f.checklist.historico).toEqual(antes.historico);
      expect(f.eventos.filter((e) => e.tipo === 'documento-alterado')).toHaveLength(1);
      expect(f.eventos.some((e) => e.tipo === 'mensagem-enviada')).toBe(false);
    });

    it('com todas as ações concluídas a ficha continua sem poder ficar pronta para proposta', () => {
      const f = comAcao();
      f.mudarEstadoDaAcao('a1', 'concluida', 'tec-1', t2, 'feito');
      expect(() => f.mudarEtapa('pronto-para-proposta', 'tec-1', t2)).toThrow(
        erro('PENDENCIAS_ABERTAS'),
      );
    });

    it('conferir ou dispensar o documento não conclui a ação, que ainda pode ser trabalhada', () => {
      const f = comAcao();
      f.atualizarDocumento('car', 'conferido', t2, undefined, 'tec-1');
      expect(f.acoes[0]?.estado).toBe('a-iniciar');
      f.dispensarItem('car', 'Não se aplica', t2, 'tec-1');
      expect(f.acoes[0]?.estado).toBe('a-iniciar');
      f.mudarEstadoDaAcao('a1', 'concluida', 'tec-1', t2, 'Encerrada à mão');
      expect(f.acoes[0]?.estado).toBe('concluida');
    });
  });

  describe('de quem depende a próxima providência', () => {
    it('enquanto aguarda órgão é o órgão; ao sair, volta o que estava escolhido', () => {
      const f = comAcao({ dependeDe: 'familia' });
      expect(deQuemDepende(f.acoes[0]!)).toBe('familia');
      f.mudarEstadoDaAcao('a1', 'aguardando-orgao', 'tec-1', t2);
      expect(deQuemDepende(f.acoes[0]!)).toBe('orgao');
      f.mudarEstadoDaAcao('a1', 'em-andamento', 'tec-1', t2);
      expect(deQuemDepende(f.acoes[0]!)).toBe('familia');
    });

    it('aguardando órgão, não aceita apontar outra pessoa', () => {
      const f = noEstado('aguardando-orgao');
      expect(() => f.alterarAcao('a1', { dependeDe: 'familia' }, 'tec-1', t2)).toThrow(
        erro('DEPENDENCIA_INCOMPATIVEL'),
      );
      const antes = f.eventos.length;
      f.alterarAcao('a1', { dependeDe: 'orgao' }, 'tec-1', t2);
      expect(f.eventos).toHaveLength(antes);
    });
  });

  describe('andamento resumido', () => {
    it('conta abertas e concluídas e lista só as abertas, sem texto livre nem pessoas', () => {
      const f = comAcao({ orgao: 'Órgão A', protocolo: 'P-1' });
      f.criarAcao(entrada({ id: 'a2', itemId: 'caf', acompanharEm: '2026-12-10' }), 'tec-1', t1);
      f.mudarEstadoDaAcao('a1', 'concluida', 'tec-1', t2, 'feito');
      f.mudarEstadoDaAcao('a2', 'aguardando-orgao', 'tec-1', t2);
      expect(f.andamentoDasAcoes()).toEqual({
        abertas: 1,
        concluidas: 1,
        acoes: [
          {
            id: 'a2',
            itemId: 'caf',
            estado: 'aguardando-orgao',
            dependeDe: 'orgao',
            acompanharEm: '2026-12-10',
            atualizadaEm: t2,
          },
        ],
      });
    });

    it('sem ações, vem vazio', () => {
      expect(ficha().andamentoDasAcoes()).toEqual({ abertas: 0, concluidas: 0, acoes: [] });
    });
  });

  describe('persistência', () => {
    it('a foto restaura as ações; ficha guardada antes delas vem sem nenhuma', () => {
      const f = comAcao({ orgao: 'Órgão A' });
      f.mudarEstadoDaAcao('a1', 'concluida', 'tec-1', t2, 'feito');
      const lida = FichaFamilia.restaurar(f.foto());
      expect(lida.acoes).toEqual(f.acoes);
      expect(lida.foto()).toEqual(f.foto());
      expect(ficha().foto()).not.toHaveProperty('acoes');
      expect(FichaFamilia.restaurar(ficha().foto()).acoes).toEqual([]);
    });

    it('a foto é uma cópia: mudar a ficha não altera a foto tirada antes', () => {
      const f = comAcao();
      const foto = f.foto();
      f.mudarEstadoDaAcao('a1', 'concluida', 'tec-1', t2, 'feito');
      expect(foto.acoes?.[0]?.estado).toBe('a-iniciar');
    });
  });
});
