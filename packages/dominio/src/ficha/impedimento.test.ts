import { describe, expect, it } from 'vitest';
import { catalogoInicialDeMT } from '../checklist/catalogo-inicial';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import {
  ESTADOS_DO_IMPEDIMENTO,
  ORIGENS_DO_IMPEDIMENTO,
  TIPOS_DE_IMPEDIMENTO,
  TRANSICOES_DO_IMPEDIMENTO,
  type EntradaDeImpedimento,
  type EstadoDoImpedimento,
} from './impedimento';
import { FichaFamilia } from './ficha-familia';

const t0 = new Date('2026-11-28T12:00:00Z');
const t1 = new Date('2026-11-29T12:00:00Z');
const t2 = new Date('2026-11-30T12:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

/** Ficha com o checklist inicial de MT: nada conferido ainda. */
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

/** Todos os documentos exigidos conferidos. */
const comChecklistConcluido = () => {
  const f = ficha();
  for (const item of f.checklist.itens)
    f.atualizarDocumento(item.id, 'conferido', t0, undefined, 'tec-1');
  return f;
};

const entrada = (extra: Partial<EntradaDeImpedimento> = {}): EntradaDeImpedimento => ({
  id: 'i1',
  tipo: 'garantia-a-avaliar',
  origem: 'consultor',
  responsavelId: 'tec-1',
  proximoPasso: 'Perguntar à instituição quais garantias ela analisa',
  ...extra,
});

describe('impedimentos além da documentação (#76)', () => {
  it('só existem tipos de registro: não há "sem garantia" nem estado "aceito"', () => {
    expect(TIPOS_DE_IMPEDIMENTO).toEqual([
      'documental',
      'garantia-nao-informada',
      'garantia-a-avaliar',
      'garantia-insuficiente-ou-recusada',
      'valor-disponivel-insuficiente',
      'aguardando-analise',
      'outro',
    ]);
    expect(ORIGENS_DO_IMPEDIMENTO).toEqual([
      'relato-do-produtor',
      'consultor',
      'retorno-da-instituicao',
    ]);
    expect(ESTADOS_DO_IMPEDIMENTO).toEqual(['a-avaliar', 'ativo', 'resolvido', 'descartado']);
  });

  describe('registrar', () => {
    it('guarda tipo, origem, autor, data, estado, justificativa, responsável e próximo passo', () => {
      const f = ficha();
      f.registrarImpedimento(entrada({ justificativa: 'Produtor não soube dizer' }), 'tec-1', t1);
      expect(f.impedimentos).toEqual([
        {
          id: 'i1',
          tipo: 'garantia-a-avaliar',
          origem: 'consultor',
          estado: 'a-avaliar',
          justificativa: 'Produtor não soube dizer',
          responsavelId: 'tec-1',
          proximoPasso: 'Perguntar à instituição quais garantias ela analisa',
          criadoPor: 'tec-1',
          criadoEm: t1,
          atualizadoEm: t1,
        },
      ]);
      expect(f.eventos.at(-1)).toEqual({
        tipo: 'impedimento-registrado',
        em: t1,
        autor: 'tec-1',
        impedimentoId: 'i1',
        impedimento: 'garantia-a-avaliar',
        origem: 'consultor',
        estado: 'a-avaliar',
        justificativa: 'Produtor não soube dizer',
      });
    });

    it('retorno da instituição nasce ativo; os demais, a avaliar; o estado inicial pode ser escolhido', () => {
      const f = ficha();
      f.registrarImpedimento(
        entrada({ id: 'a', tipo: 'aguardando-analise', origem: 'retorno-da-instituicao' }),
        'tec-1',
        t1,
      );
      f.registrarImpedimento(entrada({ id: 'b', origem: 'relato-do-produtor' }), 'tec-1', t1);
      f.registrarImpedimento(
        entrada({ id: 'c', tipo: 'aguardando-analise', estado: 'ativo' }),
        'tec-1',
        t1,
      );
      expect(f.impedimentos.map((i) => [i.id, i.estado])).toEqual([
        ['a', 'ativo'],
        ['b', 'a-avaliar'],
        ['c', 'ativo'],
      ]);
    });

    it('o tipo "outro" exige justificativa; os demais não', () => {
      const f = ficha();
      expect(() =>
        f.registrarImpedimento(entrada({ tipo: 'outro', justificativa: '  ' }), 'tec-1', t1),
      ).toThrow(erro('JUSTIFICATIVA_OBRIGATORIA'));
      expect(() => f.registrarImpedimento(entrada({ tipo: 'outro' }), 'tec-1', t1)).toThrow(
        erro('JUSTIFICATIVA_OBRIGATORIA'),
      );
      f.registrarImpedimento(
        entrada({ tipo: 'outro', justificativa: 'Aguarda vistoria' }),
        'tec-1',
        t1,
      );
      f.registrarImpedimento(entrada({ id: 'i2', tipo: 'documental' }), 'tec-1', t1);
      expect(f.impedimentos).toHaveLength(2);
    });

    it('responsável e próximo passo são obrigatórios; valores inválidos são recusados', () => {
      const f = ficha();
      expect(() => f.registrarImpedimento(entrada({ proximoPasso: ' ' }), 'tec-1', t1)).toThrow(
        erro('PROXIMO_PASSO_OBRIGATORIO'),
      );
      expect(() => f.registrarImpedimento(entrada({ responsavelId: '' }), 'tec-1', t1)).toThrow(
        erro('RESPONSAVEL_OBRIGATORIO'),
      );
      expect(() =>
        f.registrarImpedimento(entrada({ tipo: 'sem-garantia' as never }), 'tec-1', t1),
      ).toThrow(erro('TIPO_INVALIDO'));
      expect(() => f.registrarImpedimento(entrada({ origem: 'ia' as never }), 'tec-1', t1)).toThrow(
        erro('ORIGEM_INVALIDA'),
      );
      expect(() =>
        f.registrarImpedimento(entrada({ estado: 'resolvido' as never }), 'tec-1', t1),
      ).toThrow(erro('ESTADO_INVALIDO'));
      expect(() => f.registrarImpedimento(entrada({ id: ' ' }), 'tec-1', t1)).toThrow(
        erro('ID_OBRIGATORIO'),
      );
      expect(() => f.registrarImpedimento(entrada(), '  ', t1)).toThrow(erro('AUTOR_OBRIGATORIO'));
      expect(f.impedimentos).toEqual([]);
      expect(f.eventos.filter((e) => e.tipo === 'impedimento-registrado')).toEqual([]);
    });

    it('mascara CPF digitado e confere o limite depois da máscara', () => {
      const f = ficha();
      f.registrarImpedimento(
        entrada({
          justificativa: 'CPF 529.982.247-25 do avalista',
          proximoPasso: 'Ligar sobre 52998224725',
        }),
        'tec-1',
        t1,
      );
      const [i] = f.impedimentos;
      expect(JSON.stringify(i)).not.toContain('52998224725');
      expect(JSON.stringify(i)).not.toContain('529.982.247-25');
      // 71 CPFs de 11 algarismos cabem em 780 caracteres, mas gravados passam de 1000.
      const longo = Array(71).fill('52998224725').join(' ');
      expect(() =>
        f.registrarImpedimento(entrada({ id: 'i2', justificativa: longo }), 'tec-1', t1),
      ).toThrow(erro('TEXTO_LONGO_DEMAIS'));
      expect(() =>
        f.registrarImpedimento(entrada({ id: 'i3', proximoPasso: 'a'.repeat(501) }), 'tec-1', t1),
      ).toThrow(erro('TEXTO_LONGO_DEMAIS'));
    });

    it('garantia insuficiente ou recusada só vale como retorno da instituição', () => {
      const f = ficha();
      for (const origem of ['relato-do-produtor', 'consultor'] as const) {
        expect(() =>
          f.registrarImpedimento(
            entrada({ tipo: 'garantia-insuficiente-ou-recusada', origem }),
            'tec-1',
            t1,
          ),
        ).toThrow(erro('ORIGEM_INCOMPATIVEL'));
      }
      f.registrarImpedimento(
        entrada({ tipo: 'garantia-insuficiente-ou-recusada', origem: 'retorno-da-instituicao' }),
        'tec-1',
        t1,
      );
      expect(f.impedimentos[0]?.estado).toBe('ativo');
    });

    it('valor insuficiente relatado pelo produtor só fica a avaliar', () => {
      const f = ficha();
      expect(() =>
        f.registrarImpedimento(
          entrada({
            tipo: 'valor-disponivel-insuficiente',
            origem: 'relato-do-produtor',
            estado: 'ativo',
          }),
          'tec-1',
          t1,
        ),
      ).toThrow(erro('ORIGEM_INCOMPATIVEL'));
      f.registrarImpedimento(
        entrada({ tipo: 'valor-disponivel-insuficiente', origem: 'relato-do-produtor' }),
        'tec-1',
        t1,
      );
      expect(f.impedimentos[0]?.estado).toBe('a-avaliar');
    });
  });

  describe('alterar responsável e próximo passo', () => {
    it('registra o de → para e nunca reescreve a justificativa', () => {
      const f = ficha();
      f.registrarImpedimento(entrada({ justificativa: 'Relato original' }), 'tec-1', t1);
      f.alterarImpedimento(
        'i1',
        { responsavelId: 'tec-2', proximoPasso: 'Aguardar a agência' },
        'tec-1',
        t2,
      );
      expect(f.impedimentos[0]).toMatchObject({
        responsavelId: 'tec-2',
        proximoPasso: 'Aguardar a agência',
        justificativa: 'Relato original',
        criadoEm: t1,
        atualizadoEm: t2,
      });
      expect(f.eventos.at(-1)).toMatchObject({
        tipo: 'impedimento-alterado',
        alteracoes: [
          { campo: 'responsavelId', de: 'tec-1', para: 'tec-2' },
          {
            campo: 'proximoPasso',
            de: 'Perguntar à instituição quais garantias ela analisa',
            para: 'Aguardar a agência',
          },
        ],
      });
    });

    it('sem mudança real não gera evento; fechado pede reabrir; inexistente é recusado', () => {
      const f = ficha();
      f.registrarImpedimento(entrada(), 'tec-1', t1);
      const antes = f.eventos.length;
      f.alterarImpedimento('i1', { responsavelId: 'tec-1' }, 'tec-1', t2);
      expect(f.eventos).toHaveLength(antes);
      expect(() => f.alterarImpedimento('i1', { proximoPasso: ' ' }, 'tec-1', t2)).toThrow(
        erro('PROXIMO_PASSO_OBRIGATORIO'),
      );
      expect(() => f.alterarImpedimento('x', {}, 'tec-1', t2)).toThrow(
        erro('IMPEDIMENTO_NAO_ENCONTRADO'),
      );
      f.mudarEstadoDoImpedimento(
        'i1',
        'descartado',
        'consultor',
        'tec-1',
        t2,
        'Registro por engano',
      );
      expect(() => f.alterarImpedimento('i1', { proximoPasso: 'x' }, 'tec-1', t2)).toThrow(
        erro('IMPEDIMENTO_FECHADO'),
      );
    });
  });

  describe('estados e histórico', () => {
    const transicoes = ESTADOS_DO_IMPEDIMENTO.flatMap((de) =>
      ESTADOS_DO_IMPEDIMENTO.map((para) => [de, para] as const),
    );
    it.each(transicoes)('%s → %s', (de: EstadoDoImpedimento, para: EstadoDoImpedimento) => {
      const f = ficha();
      f.registrarImpedimento(entrada({ tipo: 'aguardando-analise' }), 'tec-1', t0);
      if (de === 'ativo') f.mudarEstadoDoImpedimento('i1', 'ativo', 'consultor', 'tec-1', t0);
      if (de === 'resolvido')
        f.mudarEstadoDoImpedimento('i1', 'resolvido', 'consultor', 'tec-1', t0, 'Ok');
      if (de === 'descartado')
        f.mudarEstadoDoImpedimento('i1', 'descartado', 'consultor', 'tec-1', t0, 'Engano');
      const chamada = () =>
        f.mudarEstadoDoImpedimento(
          'i1',
          para,
          'retorno-da-instituicao',
          'tec-1',
          t1,
          'Retorno fictício',
        );
      if (TRANSICOES_DO_IMPEDIMENTO[de].includes(para)) {
        chamada();
        expect(f.impedimentos[0]?.estado).toBe(para);
      } else {
        expect(chamada).toThrow(erro('TRANSICAO_INVALIDA'));
        expect(f.impedimentos[0]?.estado).toBe(de);
      }
    });

    it('resolver e descartar exigem justificativa; as demais mudanças, não', () => {
      const f = ficha();
      f.registrarImpedimento(entrada({ tipo: 'aguardando-analise' }), 'tec-1', t0);
      expect(() => f.mudarEstadoDoImpedimento('i1', 'resolvido', 'consultor', 'tec-1', t1)).toThrow(
        erro('JUSTIFICATIVA_OBRIGATORIA'),
      );
      expect(() =>
        f.mudarEstadoDoImpedimento('i1', 'descartado', 'consultor', 'tec-1', t1, ' '),
      ).toThrow(erro('JUSTIFICATIVA_OBRIGATORIA'));
      f.mudarEstadoDoImpedimento('i1', 'ativo', 'consultor', 'tec-1', t1);
      expect(f.impedimentos[0]?.estado).toBe('ativo');
    });

    it('origem e estado inválidos na mudança são recusados', () => {
      const f = ficha();
      f.registrarImpedimento(entrada({ tipo: 'aguardando-analise' }), 'tec-1', t0);
      expect(() => f.mudarEstadoDoImpedimento('i1', 'ativo', 'ia' as never, 'tec-1', t1)).toThrow(
        erro('ORIGEM_INVALIDA'),
      );
      expect(() =>
        f.mudarEstadoDoImpedimento('i1', 'aceito' as never, 'consultor', 'tec-1', t1),
      ).toThrow(erro('ESTADO_INVALIDO'));
      expect(() => f.mudarEstadoDoImpedimento('x', 'ativo', 'consultor', 'tec-1', t1)).toThrow(
        erro('IMPEDIMENTO_NAO_ENCONTRADO'),
      );
    });

    it('cenário F: resolvido após retorno atualiza estado e histórico sem apagar a avaliação anterior', () => {
      const f = ficha();
      f.registrarImpedimento(
        entrada({
          tipo: 'garantia-insuficiente-ou-recusada',
          origem: 'retorno-da-instituicao',
          justificativa: 'Agência informou que a garantia não basta',
          proximoPasso: 'Produtor conversa com a agência',
        }),
        'tec-1',
        t0,
      );
      f.mudarEstadoDoImpedimento(
        'i1',
        'resolvido',
        'retorno-da-instituicao',
        'tec-2',
        t1,
        'Nova avaliação da agência aceitou a garantia',
      );
      const [i] = f.impedimentos;
      expect(i).toMatchObject({
        estado: 'resolvido',
        // A avaliação anterior continua no registro e nos eventos.
        justificativa: 'Agência informou que a garantia não basta',
        origem: 'retorno-da-instituicao',
        fechamento: {
          estado: 'resolvido',
          origem: 'retorno-da-instituicao',
          justificativa: 'Nova avaliação da agência aceitou a garantia',
          por: 'tec-2',
          em: t1,
        },
      });
      const eventos = f.eventos.filter((e) => 'impedimentoId' in e);
      expect(eventos).toMatchObject([
        {
          tipo: 'impedimento-registrado',
          justificativa: 'Agência informou que a garantia não basta',
          estado: 'ativo',
        },
        {
          tipo: 'estado-do-impedimento-alterado',
          de: 'ativo',
          para: 'resolvido',
          origem: 'retorno-da-instituicao',
          autor: 'tec-2',
          justificativa: 'Nova avaliação da agência aceitou a garantia',
        },
      ]);
    });

    it('reabrir limpa o fechamento atual, mas o histórico guarda todos os fechamentos', () => {
      const f = ficha();
      f.registrarImpedimento(entrada({ tipo: 'aguardando-analise' }), 'tec-1', t0);
      f.mudarEstadoDoImpedimento('i1', 'resolvido', 'consultor', 'tec-1', t1, 'Análise concluída');
      f.mudarEstadoDoImpedimento(
        'i1',
        'ativo',
        'retorno-da-instituicao',
        'tec-1',
        t2,
        'Pediram nova análise',
      );
      expect(f.impedimentos[0]?.fechamento).toBeUndefined();
      expect(f.impedimentos[0]?.estado).toBe('ativo');
      const mudancas = f.eventos.filter((e) => e.tipo === 'estado-do-impedimento-alterado');
      expect(mudancas).toHaveLength(2);
      expect(mudancas[0]).toMatchObject({ para: 'resolvido', justificativa: 'Análise concluída' });
    });

    it('valor insuficiente relatado pelo produtor: só afirmar (ativar ou reabrir) exige avaliação; resolver e descartar aceitam qualquer origem', () => {
      const f = ficha();
      f.registrarImpedimento(
        entrada({ tipo: 'valor-disponivel-insuficiente', origem: 'relato-do-produtor' }),
        'tec-1',
        t0,
      );
      expect(() =>
        f.mudarEstadoDoImpedimento('i1', 'ativo', 'relato-do-produtor', 'tec-1', t1),
      ).toThrow(erro('ORIGEM_INCOMPATIVEL'));
      f.mudarEstadoDoImpedimento(
        'i1',
        'resolvido',
        'relato-do-produtor',
        'tec-1',
        t1,
        'Produtor disse que o valor já basta',
      );
      expect(f.impedimentos[0]).toMatchObject({
        estado: 'resolvido',
        fechamento: { origem: 'relato-do-produtor' },
      });
      expect(() =>
        f.mudarEstadoDoImpedimento('i1', 'ativo', 'relato-do-produtor', 'tec-1', t2),
      ).toThrow(erro('ORIGEM_INCOMPATIVEL'));
      f.mudarEstadoDoImpedimento('i1', 'ativo', 'consultor', 'tec-1', t2);
      expect(f.impedimentos[0]?.estado).toBe('ativo');
    });

    it('garantia insuficiente: afirmar ou reabrir exige o retorno da instituição; resolver e descartar aceitam qualquer origem', () => {
      const f = ficha();
      f.registrarImpedimento(
        entrada({ tipo: 'garantia-insuficiente-ou-recusada', origem: 'retorno-da-instituicao' }),
        'tec-1',
        t0,
      );
      // Resolver com justificativa: a origem fica registrada no fechamento e no histórico.
      f.mudarEstadoDoImpedimento(
        'i1',
        'resolvido',
        'consultor',
        'tec-1',
        t1,
        'Produtor trocou a garantia',
      );
      expect(f.impedimentos[0]).toMatchObject({
        estado: 'resolvido',
        fechamento: { origem: 'consultor' },
      });
      expect(f.eventos.at(-1)).toMatchObject({ para: 'resolvido', origem: 'consultor' });
      // Reabrir é afirmar de novo: por consultor não vale, pela instituição vale.
      for (const para of ['ativo', 'a-avaliar'] as const) {
        expect(() => f.mudarEstadoDoImpedimento('i1', para, 'consultor', 'tec-1', t2)).toThrow(
          erro('ORIGEM_INCOMPATIVEL'),
        );
      }
      f.mudarEstadoDoImpedimento('i1', 'ativo', 'retorno-da-instituicao', 'tec-1', t2);
      // Descartar um registro feito por engano é sempre possível.
      f.mudarEstadoDoImpedimento(
        'i1',
        'descartado',
        'consultor',
        'tec-1',
        t2,
        'Registro por engano',
      );
      expect(f.impedimentos[0]?.estado).toBe('descartado');
    });
  });

  describe('resumo e independência entre documentos e crédito', () => {
    it('cenário A: documentação pendente e garantia desconhecida → coleta continua e garantia fica a avaliar', () => {
      const f = ficha();
      const proximo = f.proximoPasso()?.id;
      f.registrarImpedimento(
        entrada({ tipo: 'garantia-a-avaliar', origem: 'consultor' }),
        'tec-1',
        t1,
      );
      expect(f.proximoPasso()?.id).toBe(proximo);
      expect(f.situacaoDoChecklist()).toBe('com-a-familia');
      expect(f.impedimentos[0]).toMatchObject({ tipo: 'garantia-a-avaliar', estado: 'a-avaliar' });
      expect(f.resumoDeImpedimentos()).toMatchObject({
        prontidaoDocumental: 'com-a-familia',
        atendimentoImpedido: false,
        abertos: 1,
      });
    });

    it('cenário B: checklist concluído e relato de que não tem garantia → registra o relato e encaminha, sem aprovar', () => {
      const f = comChecklistConcluido();
      expect(f.situacaoDoChecklist()).toBe('concluido');
      f.registrarImpedimento(
        entrada({
          tipo: 'garantia-a-avaliar',
          origem: 'relato-do-produtor',
          justificativa: 'Produtor relatou não ter garantia',
          proximoPasso: 'Encaminhar a avaliação à instituição',
        }),
        'tec-1',
        t1,
      );
      expect(f.impedimentos[0]).toMatchObject({
        origem: 'relato-do-produtor',
        estado: 'a-avaliar',
        justificativa: 'Produtor relatou não ter garantia',
      });
      // Nada é aprovado nem recusado: o relato é só registrado.
      expect(f.resumoDeImpedimentos()).toMatchObject({
        prontidaoDocumental: 'concluido',
        atendimentoImpedido: false,
        abertos: 1,
      });
      expect(JSON.stringify(f.resumoDeImpedimentos())).not.toMatch(
        /aprov|aceit|recus|sem-garantia/,
      );
    });

    it('cenário C: garantia apresentada sem análise fica aguardando, nunca aceita', () => {
      const f = ficha();
      f.registrarImpedimento(
        entrada({
          tipo: 'aguardando-analise',
          origem: 'consultor',
          estado: 'ativo',
          proximoPasso: 'Aguardar a análise',
        }),
        'tec-1',
        t1,
      );
      expect(f.impedimentos[0]).toMatchObject({ tipo: 'aguardando-analise', estado: 'ativo' });
      expect(f.resumoDeImpedimentos().impedimentos).toMatchObject([
        { tipo: 'aguardando-analise', estado: 'ativo' },
      ]);
    });

    it('cenário D: garantia recusada pela instituição impede o atendimento sem marcar documento irregular', () => {
      const f = comChecklistConcluido();
      const antes = f.checklist.itens.map((i) => [i.id, i.situacao]);
      const etapa = f.etapa;
      f.registrarImpedimento(
        entrada({
          tipo: 'garantia-insuficiente-ou-recusada',
          origem: 'retorno-da-instituicao',
          justificativa: 'Agência informou que a garantia apresentada não foi aceita',
          responsavelId: 'tec-2',
          proximoPasso: 'Marcar conversa com a agência',
        }),
        'tec-1',
        t1,
      );
      expect(f.impedimentos[0]).toMatchObject({ estado: 'ativo', responsavelId: 'tec-2' });
      expect(f.resumoDeImpedimentos().atendimentoImpedido).toBe(true);
      // Documentos, prontidão documental e etapa continuam como estavam.
      expect(f.checklist.itens.map((i) => [i.id, i.situacao])).toEqual(antes);
      expect(f.checklist.itens.some((i) => i.situacao === 'irregular')).toBe(false);
      expect(f.situacaoDoChecklist()).toBe('concluido');
      expect(f.progresso()).toBe(100);
      expect(f.etapa).toBe(etapa);
    });

    it('cenário E: valor insuficiente registra a necessidade de revisão, sem recomendar nem calcular', () => {
      const f = ficha();
      f.registrarImpedimento(
        entrada({
          tipo: 'valor-disponivel-insuficiente',
          origem: 'relato-do-produtor',
          justificativa: 'Produtor disse que o valor não cobre o projeto',
          proximoPasso: 'Revisar o projeto com o responsável',
        }),
        'tec-1',
        t1,
      );
      expect(f.impedimentos[0]).toMatchObject({
        tipo: 'valor-disponivel-insuficiente',
        estado: 'a-avaliar',
        proximoPasso: 'Revisar o projeto com o responsável',
      });
      expect(Object.keys(f.impedimentos[0]!)).not.toContain('valor');
    });

    it('independência: o documento não decide o impedimento e o impedimento não decide o documento', () => {
      const f = ficha();
      f.registrarImpedimento(entrada({ tipo: 'documental', origem: 'consultor' }), 'tec-1', t1);
      for (const item of f.checklist.itens)
        f.atualizarDocumento(item.id, 'conferido', t2, undefined, 'tec-1');
      // Documentos completos não resolvem nem descartam o impedimento.
      expect(f.situacaoDoChecklist()).toBe('concluido');
      expect(f.impedimentos[0]?.estado).toBe('a-avaliar');
      // E o impedimento ativo não rebaixa a prontidão documental.
      f.mudarEstadoDoImpedimento('i1', 'ativo', 'retorno-da-instituicao', 'tec-1', t2);
      expect(f.resumoDeImpedimentos()).toMatchObject({
        prontidaoDocumental: 'concluido',
        atendimentoImpedido: true,
      });
      expect(f.progresso()).toBe(100);
    });

    it('múltiplos impedimentos simultâneos; fechados saem da lista e entram na contagem', () => {
      const f = ficha();
      f.registrarImpedimento(entrada({ id: 'a', tipo: 'garantia-nao-informada' }), 'tec-1', t0);
      f.registrarImpedimento(
        entrada({ id: 'b', tipo: 'valor-disponivel-insuficiente', origem: 'consultor' }),
        'tec-1',
        t0,
      );
      f.registrarImpedimento(
        entrada({ id: 'c', tipo: 'outro', justificativa: 'Aguarda vistoria', estado: 'ativo' }),
        'tec-1',
        t1,
      );
      f.mudarEstadoDoImpedimento(
        'a',
        'resolvido',
        'consultor',
        'tec-1',
        t1,
        'Produtor informou a garantia',
      );
      const resumo = f.resumoDeImpedimentos();
      expect(resumo).toMatchObject({ abertos: 2, fechados: 1, atendimentoImpedido: true });
      expect(resumo.impedimentos.map((i) => i.id)).toEqual(['b', 'c']);
      // O resumo não carrega texto livre nem pessoas.
      expect(JSON.stringify(resumo)).not.toMatch(/Aguarda vistoria|tec-1|Produtor/);
      expect(f.impedimentos).toHaveLength(3);
    });

    it('ausência de impedimentos: documentos prontos não são "crédito liberado"', () => {
      const resumo = comChecklistConcluido().resumoDeImpedimentos();
      expect(resumo).toEqual({
        prontidaoDocumental: 'concluido',
        atendimentoImpedido: false,
        abertos: 0,
        fechados: 0,
        impedimentos: [],
      });
    });
  });

  it('sobrevive a foto e restauração, inclusive de foto antiga sem impedimentos', () => {
    const f = ficha();
    f.registrarImpedimento(entrada({ justificativa: 'Relato' }), 'tec-1', t1);
    f.mudarEstadoDoImpedimento('i1', 'resolvido', 'consultor', 'tec-1', t2, 'Retorno');
    const restaurada = FichaFamilia.restaurar(f.foto());
    expect(restaurada.impedimentos).toEqual(f.impedimentos);
    expect(restaurada.eventos).toEqual(f.eventos);
    const antiga = f.foto();
    delete antiga.impedimentos;
    expect(FichaFamilia.restaurar(antiga).impedimentos).toEqual([]);
    // A foto é uma cópia: mexer nela não muda a ficha.
    const foto = f.foto();
    (foto.impedimentos![0] as { estado: string }).estado = 'ativo';
    expect(f.impedimentos[0]?.estado).toBe('resolvido');
  });
});
