import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { FichaFamilia } from '../ficha/ficha-familia';
import { catalogoInicialDeMT } from './catalogo-inicial';
import { ModeloDeChecklist } from './modelo-de-checklist';
import { Requisito, type DadosNovoRequisito } from './requisito';

const t0 = new Date('2026-11-28T12:00:00Z');
const t1 = new Date('2026-11-29T12:00:00Z');
const t2 = new Date('2026-11-30T12:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

const novaFicha = () =>
  FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Ana Exemplo',
    telefone: '65999990001',
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'painel',
    agora: t0,
  });

const requisito = (id: string, extra: Partial<DadosNovoRequisito> = {}) =>
  Requisito.criar({
    id,
    nome: `Requisito ${id}`,
    nomeSimples: `o requisito ${id}`,
    descricao: '',
    camada: 3,
    linkDeReferencia: 'https://www.gov.br/incra/pt-br',
    regras: [],
    revisadoPor: 'adm-coop',
    agora: t0,
    ...extra,
  });

const modelo = (ids: string[], id = 'm1') =>
  ModeloDeChecklist.criar({
    id,
    nome: 'Modelo',
    descricao: '',
    uf: 'MT',
    requisitoIds: ids,
    revisadoPor: 'adm-coop',
    agora: t0,
  });

describe('montagem do checklist da ficha', () => {
  it('monta a partir do modelo e do catálogo, como cópia pendente de cada requisito', () => {
    const { requisitos, modelo: mt } = catalogoInicialDeMT(t0);
    const ficha = novaFicha();
    const incluidos = ficha.montarChecklist(mt, requisitos, t0);
    expect(incluidos).toHaveLength(7);
    expect(ficha.checklist.modeloId).toBe(mt.id);
    expect(ficha.checklist.itens[0]).toMatchObject({
      id: 'cpf',
      requisitoId: 'cpf',
      origem: 'modelo',
      nomeSimples: 'o CPF',
      camada: 1,
      situacao: 'pendente',
    });
    expect(ficha.checklist.historico).toEqual([
      expect.objectContaining({ tipo: 'modelo-aplicado', modeloId: mt.id, autor: 'sistema' }),
    ]);
  });

  it('requisito inativo não entra em checklist novo', () => {
    const a = requisito('a');
    const b = requisito('b');
    b.alterarSituacao('inativo', 'adm-coop', t1);
    const ficha = novaFicha();
    ficha.montarChecklist(modelo(['a', 'b']), [a, b], t0);
    expect(ficha.checklist.itens.map((i) => i.id)).toEqual(['a']);
  });

  it('só entram os requisitos cujas regras valem para o perfil (arrendatário → contrato)', () => {
    const cpf = requisito('cpf', { camada: 1 });
    const contrato = requisito('contrato-arrendamento', {
      regras: [{ tiposDePosse: ['arrendada'] }],
    });
    const anuencia = requisito('anuencia-do-dono', { regras: [{ tiposDePosse: ['arrendada'] }] });
    const m = modelo(['cpf', 'contrato-arrendamento', 'anuencia-do-dono']);

    const dona = novaFicha();
    dona.registrarDado('tipoDePosse', 'propria', 'intermediario', t0);
    dona.montarChecklist(m, [cpf, contrato, anuencia], t0);
    expect(dona.checklist.itens.map((i) => i.id)).toEqual(['cpf']);

    const arrendataria = novaFicha();
    arrendataria.registrarDado('tipoDePosse', 'arrendada', 'intermediario', t0);
    arrendataria.montarChecklist(m, [cpf, contrato, anuencia], t0);
    expect(arrendataria.checklist.itens.map((i) => i.id)).toEqual([
      'cpf',
      'contrato-arrendamento',
      'anuencia-do-dono',
    ]);
  });

  it('o perfil usa UF, município, posse, atividades, área e linha de crédito da ficha', () => {
    const ficha = novaFicha();
    expect(ficha.perfil()).toEqual({ uf: 'MT', municipio: 'Poconé', atividades: [] });
    ficha.registrarDado('tipoDePosse', 'parceria', 'intermediario', t0);
    ficha.registrarDado('atividades', ['apicultura'], 'intermediario', t0);
    ficha.registrarDado('areaHectares', 12, 'audio', t0);
    ficha.confirmarDado('areaHectares', 'agricultor', t0);
    ficha.registrarDado('linhaDeCredito', 'Pronaf-Custeio', 'intermediario', t0);
    expect(ficha.perfil()).toEqual({
      uf: 'MT',
      municipio: 'Poconé',
      atividades: ['apicultura'],
      tipoDePosse: 'parceria',
      areaHectares: 12,
      linhaDeCredito: 'pronaf-custeio',
    });
  });

  it('rascunho de áudio ou texto não entra no perfil até alguém confirmar', () => {
    const contrato = requisito('contrato', { regras: [{ tiposDePosse: ['arrendada'] }] });
    const ficha = novaFicha();
    ficha.registrarDado('tipoDePosse', 'arrendada', 'audio', t0);
    expect(ficha.perfil().tipoDePosse).toBeUndefined();
    expect(ficha.montarChecklist(modelo(['contrato']), [contrato], t0)).toEqual([]);
    ficha.confirmarDado('tipoDePosse', 'intermediario', t1);
    expect(ficha.montarChecklist(modelo(['contrato']), [contrato], t1)).toEqual(['contrato']);
  });

  it('mudar o perfil e montar de novo inclui só o que passou a valer e preserva o andamento', () => {
    const cpf = requisito('cpf', { camada: 1 });
    const contrato = requisito('contrato', { regras: [{ tiposDePosse: ['arrendada'] }] });
    const m = modelo(['cpf', 'contrato']);
    const ficha = novaFicha();
    ficha.montarChecklist(m, [cpf, contrato], t0);
    ficha.atualizarDocumento('cpf', 'conferido', t1);
    ficha.registrarDado('tipoDePosse', 'arrendada', 'intermediario', t1);

    expect(ficha.montarChecklist(m, [cpf, contrato], t1)).toEqual(['contrato']);
    expect(ficha.checklist.item('cpf')?.situacao).toBe('conferido');
    expect(ficha.checklist.item('contrato')?.situacao).toBe('pendente');
    // sem nada novo, não registra de novo
    const antes = ficha.checklist.historico.length;
    expect(ficha.montarChecklist(m, [cpf, contrato], t2)).toEqual([]);
    expect(ficha.checklist.historico).toHaveLength(antes);
  });

  it('trocar de modelo registra a troca mesmo sem itens novos', () => {
    const cpf = requisito('cpf');
    const ficha = novaFicha();
    ficha.montarChecklist(modelo(['cpf'], 'm1'), [cpf], t0);
    expect(ficha.montarChecklist(modelo(['cpf'], 'm2'), [cpf], t1)).toEqual([]);
    expect(ficha.checklist.modeloId).toBe('m2');
    expect(ficha.checklist.historico.at(-1)).toMatchObject({ tipo: 'modelo-aplicado', itens: [] });
  });

  it('o checklist é independente: mudar ou inativar o requisito não altera a ficha', () => {
    const cpf = requisito('cpf');
    const ficha = novaFicha();
    ficha.montarChecklist(modelo(['cpf']), [cpf], t0);
    cpf.revisar(
      { nomeSimples: 'o cadastro de pessoa física', linkDeReferencia: 'https://outro.gov.br/' },
      'adm-coop',
      t1,
    );
    cpf.alterarSituacao('inativo', 'adm-coop', t1);
    expect(ficha.checklist.item('cpf')).toMatchObject({
      nomeSimples: 'o requisito cpf',
      linkDeReferencia: 'https://www.gov.br/incra/pt-br',
    });
    expect(ficha.proximoPasso()?.id).toBe('cpf');
  });

  it('exige autor e atualiza a data da ficha', () => {
    const cpf = requisito('cpf');
    const ficha = novaFicha();
    expect(() => ficha.montarChecklist(modelo(['cpf']), [cpf], t1, ' ')).toThrow(
      erro('AUTOR_OBRIGATORIO'),
    );
    ficha.montarChecklist(modelo(['cpf']), [cpf], t1);
    expect(ficha.atualizadaEm).toEqual(t1);
  });
});

describe('ajustes no checklist de uma ficha específica', () => {
  const montada = () => {
    const ficha = novaFicha();
    ficha.montarChecklist(modelo(['a', 'b']), [requisito('a', { camada: 1 }), requisito('b')], t0);
    return ficha;
  };

  describe('acrescentar', () => {
    it('requisito do catálogo, com histórico e origem do intermediário', () => {
      const ficha = montada();
      const extra = requisito('anuencia', { camada: 3 });
      const item = ficha.acrescentarRequisito(extra, t1, 'tec-coop');
      expect(item).toMatchObject({ id: 'anuencia', origem: 'intermediario' });
      expect(ficha.checklist.historico.at(-1)).toEqual({
        tipo: 'item-acrescentado',
        em: t1,
        autor: 'tec-coop',
        itemId: 'anuencia',
        requisitoId: 'anuencia',
      });
      expect(ficha.atualizadaEm).toEqual(t1);
    });

    it('recusa requisito inativo e repetido', () => {
      const ficha = montada();
      const inativo = requisito('velho');
      inativo.alterarSituacao('inativo', 'adm', t1);
      expect(() => ficha.acrescentarRequisito(inativo, t1, 'tec')).toThrow(
        erro('REQUISITO_INATIVO'),
      );
      expect(() => ficha.acrescentarRequisito(requisito('a'), t1, 'tec')).toThrow(
        erro('ITEM_JA_NO_CHECKLIST'),
      );
    });

    it('exigência avulsa (fora do catálogo), com link opcional', () => {
      const ficha = montada();
      const item = ficha.acrescentarItemAvulso(
        {
          id: 'avulso-1',
          nome: 'Declaração do banco',
          nomeSimples: 'a declaração que o banco pediu',
          camada: 2,
          validadeEmDias: 30,
          orgaoEmissor: 'Banco',
          linkDeReferencia: 'https://exemplo.org/regra',
        },
        t1,
        'tec-coop',
      );
      expect(item).toMatchObject({
        origem: 'intermediario',
        situacao: 'pendente',
        validadeEmDias: 30,
      });
      expect(item.requisitoId).toBeUndefined();
      const semLink = ficha.acrescentarItemAvulso(
        { id: 'avulso-2', nome: 'Outro', nomeSimples: 'outro papel', camada: 4 },
        t1,
        'tec-coop',
      );
      expect(semLink.linkDeReferencia).toBeUndefined();
      expect(ficha.checklist.itens.map((i) => i.camada)).toEqual([1, 2, 3, 4]);
    });

    it.each([
      [{ id: 'a' }, 'ITEM_JA_NO_CHECKLIST'],
      [{ id: ' ' }, 'ID_OBRIGATORIO'],
      [{ nome: ' ' }, 'NOME_INVALIDO'],
      [{ nomeSimples: ' ' }, 'NOME_SIMPLES_INVALIDO'],
      [{ camada: 7 }, 'CAMADA_INVALIDA'],
      [{ linkDeReferencia: 'sem-link' }, 'LINK_DE_REFERENCIA_INVALIDO'],
      [{ validadeEmDias: -2 }, 'VALIDADE_INVALIDA'],
      [{ orgaoEmissor: '' }, 'ORGAO_EMISSOR_VAZIO'],
    ])('recusa item avulso inválido %o', (extra, codigo) => {
      const entrada = { id: 'novo', nome: 'N', nomeSimples: 'n', camada: 2, ...extra };
      expect(() => montada().acrescentarItemAvulso(entrada, t1, 'tec')).toThrow(erro(codigo));
    });
  });

  describe('dispensar e reativar', () => {
    it('dispensa com motivo: sai do próximo passo e do progresso, e fica no histórico', () => {
      const ficha = montada();
      expect(ficha.proximoPasso()?.id).toBe('a');
      ficha.dispensarItem('a', ' A família já entregou ao banco ', t1, 'tec-coop');
      expect(ficha.checklist.item('a')?.dispensa).toEqual({
        motivo: 'A família já entregou ao banco',
        por: 'tec-coop',
        em: t1,
      });
      expect(ficha.proximoPasso()?.id).toBe('b');
      expect(ficha.checklist.ativos.map((i) => i.id)).toEqual(['b']);
      ficha.atualizarDocumento('b', 'conferido', t1);
      expect(ficha.progresso()).toBe(100);
      expect(ficha.checklist.historico.at(-2)).toMatchObject({
        tipo: 'item-dispensado',
        itemId: 'a',
        motivo: 'A família já entregou ao banco',
      });
    });

    it('exige motivo, item existente e não dispensado', () => {
      const ficha = montada();
      expect(() => ficha.dispensarItem('a', '  ', t1, 'tec')).toThrow(erro('MOTIVO_OBRIGATORIO'));
      expect(() => ficha.dispensarItem('zzz', 'x', t1, 'tec')).toThrow(erro('ITEM_NAO_ENCONTRADO'));
      ficha.dispensarItem('a', 'motivo', t1, 'tec');
      expect(() => ficha.dispensarItem('a', 'motivo', t1, 'tec')).toThrow(
        erro('ITEM_JA_DISPENSADO'),
      );
    });

    it('item dispensado não muda de situação nem é alterado até ser reativado', () => {
      const ficha = montada();
      ficha.dispensarItem('a', 'motivo', t1, 'tec');
      expect(() => ficha.atualizarDocumento('a', 'conferido', t1)).toThrow(erro('ITEM_DISPENSADO'));
      expect(() => ficha.alterarItem('a', { nome: 'x' }, t1, 'tec')).toThrow(
        erro('ITEM_DISPENSADO'),
      );
      ficha.reativarItem('a', t2, 'tec');
      expect(ficha.checklist.item('a')?.dispensa).toBeUndefined();
      expect(ficha.proximoPasso()?.id).toBe('a');
      expect(ficha.checklist.historico.at(-1)).toMatchObject({
        tipo: 'item-reativado',
        itemId: 'a',
      });
      expect(() => ficha.reativarItem('a', t2, 'tec')).toThrow(erro('ITEM_NAO_DISPENSADO'));
    });

    it('montar de novo não reabre item dispensado', () => {
      const ficha = montada();
      ficha.dispensarItem('a', 'motivo', t1, 'tec');
      ficha.montarChecklist(modelo(['a', 'b']), [requisito('a'), requisito('b')], t2);
      expect(ficha.checklist.item('a')?.dispensa).toBeDefined();
    });

    it('com tudo dispensado, não há próximo passo, progresso é 0 e não fica pronta para proposta', () => {
      const ficha = montada();
      ficha.dispensarItem('a', 'm', t1, 'tec');
      ficha.dispensarItem('b', 'm', t1, 'tec');
      expect(ficha.proximoPasso()).toBeUndefined();
      expect(ficha.progresso()).toBe(0);
      expect(ficha.checklist.completo()).toBe(false);
      expect(() => ficha.mudarEtapa('pronto-para-proposta', 'tec', t2)).toThrow(
        erro('PENDENCIAS_ABERTAS'),
      );
    });

    it('item dispensado não impede a ficha de ficar pronta para proposta', () => {
      const ficha = montada();
      ficha.dispensarItem('a', 'motivo', t1, 'tec');
      ficha.atualizarDocumento('b', 'conferido', t1);
      ficha.mudarEtapa('pronto-para-proposta', 'tec', t2);
      expect(ficha.etapa).toBe('pronto-para-proposta');
    });
  });

  describe('alterar', () => {
    it('muda o item só nesta ficha e registra o antes e o depois', () => {
      const ficha = montada();
      ficha.alterarItem(
        'b',
        {
          nomeSimples: 'um papel da terra novo',
          camada: 2,
          validadeEmDias: 60,
          orgaoEmissor: 'Cartório',
          linkDeReferencia: 'https://exemplo.org/nova-norma',
        },
        t1,
        'tec-coop',
      );
      expect(ficha.checklist.item('b')).toMatchObject({
        nomeSimples: 'um papel da terra novo',
        camada: 2,
        validadeEmDias: 60,
        orgaoEmissor: 'Cartório',
        atualizadoEm: t1,
      });
      const evento = ficha.checklist.historico.at(-1);
      expect(evento).toMatchObject({ tipo: 'item-alterado', autor: 'tec-coop', itemId: 'b' });
      expect(evento && 'alteracoes' in evento ? evento.alteracoes : []).toContainEqual({
        campo: 'camada',
        de: 3,
        para: 2,
      });
      expect(ficha.checklist.itens.map((i) => i.id)).toEqual(['a', 'b']);
    });

    it('null apaga órgão e validade; item mantém o resto', () => {
      const ficha = montada();
      ficha.alterarItem('b', { validadeEmDias: 60, orgaoEmissor: 'X' }, t1, 'tec');
      ficha.alterarItem(
        'b',
        { validadeEmDias: null, orgaoEmissor: null, nome: 'Novo', descricao: 'd' },
        t2,
        'tec',
      );
      const b = ficha.checklist.item('b');
      expect(b).toMatchObject({ nome: 'Novo', descricao: 'd' });
      expect(b?.validadeEmDias).toBeUndefined();
      expect(b?.orgaoEmissor).toBeUndefined();
    });

    it('sem mudança de verdade, não registra nada', () => {
      const ficha = montada();
      const antes = ficha.checklist.historico.length;
      ficha.alterarItem('b', { nome: 'Requisito b', camada: 3 }, t1, 'tec');
      expect(ficha.checklist.historico).toHaveLength(antes);
    });

    it.each([
      [{ nome: ' ' }, 'NOME_INVALIDO'],
      [{ nomeSimples: ' ' }, 'NOME_SIMPLES_INVALIDO'],
      [{ camada: 0 }, 'CAMADA_INVALIDA'],
      [{ linkDeReferencia: ' ' }, 'LINK_DE_REFERENCIA_OBRIGATORIO'],
      [{ validadeEmDias: 0 }, 'VALIDADE_INVALIDA'],
      [{ orgaoEmissor: ' ' }, 'ORGAO_EMISSOR_VAZIO'],
    ])('recusa alteração inválida %o', (mudanca, codigo) => {
      expect(() => montada().alterarItem('b', mudanca, t1, 'tec')).toThrow(erro(codigo));
    });

    it('item inexistente e autor vazio', () => {
      const ficha = montada();
      expect(() => ficha.alterarItem('zzz', { nome: 'x' }, t1, 'tec')).toThrow(
        erro('ITEM_NAO_ENCONTRADO'),
      );
      expect(() => ficha.alterarItem('b', { nome: 'x' }, t1, ' ')).toThrow(
        erro('AUTOR_OBRIGATORIO'),
      );
    });
  });

  describe('situação do item', () => {
    it('vai para o histórico, com autor, de e para', () => {
      const ficha = montada();
      ficha.atualizarDocumento('a', 'irregular', t1, ' vencido ', 'tec-coop');
      expect(ficha.checklist.historico.at(-1)).toEqual({
        tipo: 'situacao-alterada',
        em: t1,
        autor: 'tec-coop',
        itemId: 'a',
        de: 'pendente',
        para: 'irregular',
        observacao: 'vencido',
      });
      expect(ficha.proximoPasso()).toMatchObject({ id: 'a', observacao: 'vencido' });
      ficha.atualizarDocumento('a', 'conferido', t2, undefined, 'tec-coop');
      expect(ficha.checklist.item('a')?.observacao).toBeUndefined();
    });

    it('recusa situação inválida e item inexistente', () => {
      const ficha = montada();
      expect(() => ficha.atualizarDocumento('a', 'perdido' as never, t1)).toThrow(
        erro('SITUACAO_INVALIDA'),
      );
      expect(() => ficha.atualizarDocumento('zzz', 'enviado', t1)).toThrow(
        erro('ITEM_NAO_ENCONTRADO'),
      );
    });
  });

  it('foto e restaurar preservam itens, dispensa e histórico', () => {
    const ficha = montada();
    ficha.dispensarItem('a', 'motivo', t1, 'tec');
    ficha.alterarItem('b', { nome: 'B2' }, t1, 'tec');
    const restaurada = FichaFamilia.restaurar(ficha.foto());
    expect(restaurada.foto()).toEqual(ficha.foto());
    expect(restaurada.checklist.item('a')?.dispensa?.motivo).toBe('motivo');
  });
});
