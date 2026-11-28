import { Cpf } from '../compartilhado/cpf';
import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { catalogoInicialDeMT } from '../checklist/catalogo-inicial';
import { FichaFamilia, type DadosNovaFicha, type FotoDaFicha } from './ficha-familia';

const agora = new Date('2026-11-28T12:00:00Z');
const depois = new Date('2026-11-29T12:00:00Z');

const comChecklist = (ficha: FichaFamilia) => {
  const { requisitos, modelo } = catalogoInicialDeMT(agora);
  ficha.montarChecklist(modelo, requisitos, agora);
  return ficha;
};

const dados = (extra: Partial<DadosNovaFicha> = {}): DadosNovaFicha => ({
  id: 'ficha-1',
  nomeResponsavel: 'Maria Exemplo',
  telefone: '65999990001',
  municipio: 'Poconé',
  uf: 'mt',
  origem: 'painel',
  agora,
  ...extra,
});

describe('FichaFamilia', () => {
  describe('criar', () => {
    it('nasce com o checklist vazio: ele é montado a partir do modelo e das regras', () => {
      const ficha = FichaFamilia.criar(dados());
      expect(ficha.uf).toBe('MT');
      expect(ficha.checklist.itens).toEqual([]);
      expect(ficha.proximoPasso()).toBeUndefined();
      expect(ficha.progresso()).toBe(0);
    });

    it('com o modelo inicial de MT, os 7 documentos começam pendentes e o progresso é zero', () => {
      const ficha = comChecklist(FichaFamilia.criar(dados()));
      expect(ficha.checklist.itens.map((i) => i.id)).toEqual([
        'cpf',
        'identidade',
        'comprovante-residencia',
        'caf',
        'comprovante-terra',
        'car',
        'consulta-embargo',
      ]);
      expect(ficha.checklist.itens.every((i) => i.situacao === 'pendente')).toBe(true);
      expect(ficha.progresso()).toBe(0);
    });

    it('pode nascer sem CPF (o agricultor pode não ter informado ainda)', () => {
      expect(FichaFamilia.criar(dados()).cpf).toBeUndefined();
      expect(FichaFamilia.criar(dados({ cpf: '529.982.247-25' })).cpf?.valor).toBe('52998224725');
    });

    it.each([
      [{ nomeResponsavel: ' ' }, 'NOME_INVALIDO'],
      [{ uf: 'Mato Grosso' }, 'UF_INVALIDA'],
      [{ cpf: '000' }, 'CPF_INVALIDO'],
      [{ telefone: '123' }, 'TELEFONE_INVALIDO'],
    ] as const)('recusa dados inválidos %o', (extra, codigo) => {
      expect(() => FichaFamilia.criar(dados(extra))).toThrow(
        expect.objectContaining({ codigo }) as ErroDeDominio,
      );
    });
  });

  describe('proximoPasso', () => {
    it('é o primeiro documento pendente, na ordem das camadas', () => {
      const ficha = comChecklist(FichaFamilia.criar(dados()));
      expect(ficha.proximoPasso()?.id).toBe('cpf');
      ficha.atualizarDocumento('cpf', 'conferido', depois);
      ficha.atualizarDocumento('identidade', 'enviado', depois);
      expect(ficha.proximoPasso()?.id).toBe('comprovante-residencia');
    });

    it('prioriza documento irregular sobre pendente', () => {
      const ficha = comChecklist(FichaFamilia.criar(dados()));
      ficha.atualizarDocumento('car', 'irregular', depois, 'CAR suspenso por sobreposição');
      expect(ficha.proximoPasso()).toMatchObject({
        id: 'car',
        observacao: 'CAR suspenso por sobreposição',
      });
    });

    it('não há próximo passo quando tudo foi enviado ou conferido', () => {
      const ficha = comChecklist(FichaFamilia.criar(dados()));
      for (const d of ficha.checklist.itens) ficha.atualizarDocumento(d.id, 'conferido', depois);
      expect(ficha.proximoPasso()).toBeUndefined();
      expect(ficha.progresso()).toBe(100);
    });
  });

  describe('situacaoDoChecklist', () => {
    const todos = (situacao: 'enviado' | 'conferido') => {
      const ficha = comChecklist(FichaFamilia.criar(dados()));
      for (const d of ficha.documentos) ficha.atualizarDocumento(d.tipo, situacao, depois);
      return ficha;
    };

    it('todos enviados: aguarda conferência', () => {
      expect(todos('enviado').situacaoDoChecklist()).toBe('aguardando-conferencia');
    });

    it('mistura de enviado e conferido: ainda aguarda conferência', () => {
      const ficha = todos('conferido');
      ficha.atualizarDocumento('car', 'enviado', depois);
      expect(ficha.situacaoDoChecklist()).toBe('aguardando-conferencia');
    });

    it('pendente ou irregular com enviado: a família ainda tem o que fazer', () => {
      const pendente = todos('enviado');
      pendente.atualizarDocumento('caf', 'pendente', depois);
      expect(pendente.situacaoDoChecklist()).toBe('com-a-familia');
      const irregular = todos('enviado');
      irregular.atualizarDocumento('car', 'irregular', depois, 'CAR suspenso');
      expect(irregular.situacaoDoChecklist()).toBe('com-a-familia');
    });

    it('todos conferidos: concluído', () => {
      expect(todos('conferido').situacaoDoChecklist()).toBe('concluido');
    });
  });

  describe('atualizarDocumento', () => {
    it('exige observação para marcar irregular', () => {
      const ficha = comChecklist(FichaFamilia.criar(dados()));
      expect(() => ficha.atualizarDocumento('caf', 'irregular', depois, '  ')).toThrow(
        expect.objectContaining({ codigo: 'OBSERVACAO_OBRIGATORIA' }) as ErroDeDominio,
      );
    });

    it('atualiza a data da ficha', () => {
      const ficha = comChecklist(FichaFamilia.criar(dados()));
      ficha.atualizarDocumento('caf', 'enviado', depois);
      expect(ficha.atualizadaEm).toEqual(depois);
    });
  });

  describe('dados cadastrais', () => {
    it('registrar e confirmar atualizam a data da ficha', () => {
      const ficha = FichaFamilia.criar(dados());
      ficha.registrarDado('areaHectares', 8, 'audio', depois);
      expect(ficha.atualizadaEm).toEqual(depois);
      const maisTarde = new Date('2026-11-30T12:00:00Z');
      ficha.confirmarDado('areaHectares', 'agricultor', maisTarde);
      expect(ficha.atualizadaEm).toEqual(maisTarde);
      expect(ficha.dados.campo('areaHectares')?.confirmacao).toBe('confirmado-pelo-agricultor');
    });

    it('ficha gravada antes do checklist restaura com o checklist vazio', () => {
      const antiga: Partial<FotoDaFicha> = FichaFamilia.criar(dados()).foto();
      delete antiga.checklist;
      expect(FichaFamilia.restaurar(antiga as FotoDaFicha).checklist.itens).toEqual([]);
    });

    it('ficha gravada antes dos dados cadastrais restaura com dados vazios', () => {
      const antiga: Partial<FotoDaFicha> = FichaFamilia.criar(dados()).foto();
      delete antiga.dadosCadastrais;
      const restaurada = FichaFamilia.restaurar(antiga as FotoDaFicha);
      expect(restaurada.dados.preenchidos()).toEqual([]);
    });
  });

  it('foto e restaurar são inversos', () => {
    const ficha = comChecklist(FichaFamilia.criar(dados({ cpf: '52998224725' })));
    ficha.atualizarDocumento('caf', 'conferido', depois);
    ficha.registrarDado('tipoDePosse', 'posse', 'audio', depois);
    expect(FichaFamilia.restaurar(ficha.foto()).foto()).toEqual(ficha.foto());
  });
});

describe('FichaFamilia: consentimento', () => {
  const agora = new Date('2026-11-28T12:00:00Z');
  const nova = () =>
    comChecklist(
      FichaFamilia.criar({
        id: 'c',
        nomeResponsavel: 'Agricultor(a)',
        telefone: '65999990009',
        municipio: '',
        uf: 'MT',
        origem: 'whatsapp',
        agora,
      }),
    );
  const aceite = { aceito: true, em: agora, versao: 'v1', canal: 'whatsapp' } as const;

  it('começa sem consentimento e guarda data, versão e canal', () => {
    const f = nova();
    expect(f.consentiu).toBe(false);
    f.marcarConsentimentoPedido(agora);
    f.registrarConsentimento(aceite);
    const volta = FichaFamilia.restaurar(f.foto());
    expect(volta.consentiu).toBe(true);
    expect(volta.consentimento).toEqual(aceite);
    expect(volta.consentimentoPedidoEm).toEqual(agora);
  });

  it('pedido de exclusão revoga o aceite e vai para a linha do tempo', () => {
    const f = nova();
    f.registrarConsentimento(aceite);
    f.pedirExclusaoDosDados(agora);
    expect(f.consentiu).toBe(false);
    expect(f.eventos.at(-1)).toMatchObject({ tipo: 'exclusao-de-dados-pedida' });
  });
});

describe('FichaFamilia: anexos', () => {
  const agora = new Date('2026-11-28T12:00:00Z');
  const nova = () =>
    comChecklist(
      FichaFamilia.criar({
        id: 'a',
        nomeResponsavel: 'Família Exemplo',
        telefone: '65999990009',
        municipio: '',
        uf: 'MT',
        origem: 'whatsapp',
        agora,
      }),
    );
  const cpf = (f: FichaFamilia) => f.documentos.find((d) => d.tipo === 'cpf');

  it('anexo muda para enviado e sobrevive à conferência; não desfaz o conferido', () => {
    const f = nova();
    f.guardarArquivoSemTipo('x.jpg', agora);
    expect(FichaFamilia.restaurar(f.foto()).arquivosSemTipo).toEqual(['x.jpg']);
    f.classificarArquivosSemTipo('cpf', agora);
    expect(f.arquivosSemTipo).toEqual([]);
    expect(cpf(f)).toMatchObject({ situacao: 'enviado', anexos: ['x.jpg'] });
    f.atualizarDocumento('cpf', 'conferido', agora);
    f.anexarDocumento('cpf', 'y.jpg', agora);
    expect(cpf(f)).toMatchObject({ situacao: 'conferido', anexos: ['x.jpg', 'y.jpg'] });
  });
});

describe('FichaFamilia.informarCpf (#73)', () => {
  const agora = new Date('2026-11-28T12:00:00Z');
  const nova = () =>
    comChecklist(
      FichaFamilia.criar({
        id: 'f',
        nomeResponsavel: 'Família Exemplo',
        telefone: '5565999990009',
        municipio: '',
        uf: 'MT',
        origem: 'whatsapp',
        agora,
      }),
    );
  const cpf = Cpf.criar('52998224725');
  const outro = Cpf.criar('11144477735');
  const situacao = (f: FichaFamilia) => f.documentos.find((d) => d.tipo === 'cpf')?.situacao;

  it('guarda o CPF como enviado e não desfaz a conferência', () => {
    const f = nova();
    expect(f.informarCpf(cpf, agora)).toBe(true);
    expect(situacao(f)).toBe('enviado');
    f.atualizarDocumento('cpf', 'conferido', agora);
    expect(f.informarCpf(cpf, agora)).toBe(true);
    expect(situacao(f)).toBe('conferido');
  });

  it('só troca um CPF diferente se o atual estiver irregular', () => {
    const f = nova();
    f.informarCpf(cpf, agora);
    expect(f.informarCpf(outro, agora)).toBe(false);
    expect(f.cpf).toEqual(cpf);
    f.atualizarDocumento('cpf', 'irregular', agora, 'número errado');
    expect(f.informarCpf(outro, agora)).toBe(true);
    expect(f.cpf).toEqual(outro);
  });
});

describe('FichaFamilia: frente e verso (#80)', () => {
  const agora = new Date('2026-11-28T12:00:00Z');
  const nova = () =>
    comChecklist(
      FichaFamilia.criar({
        id: 'f',
        nomeResponsavel: 'Família Exemplo',
        telefone: '5565999990009',
        municipio: '',
        uf: 'MT',
        origem: 'whatsapp',
        agora,
      }),
    );
  const identidade = (f: FichaFamilia) => f.documentos.find((d) => d.tipo === 'identidade');

  it('guarda todos os arquivos, sem repetir o mesmo', () => {
    const f = nova();
    for (const a of ['frente.jpg', 'verso.jpg', 'verso.jpg'])
      f.anexarDocumento('identidade', a, agora);
    expect(identidade(f)?.anexos).toEqual(['frente.jpg', 'verso.jpg']);
  });

  it('os pendentes se acumulam e vão todos para o tipo informado', () => {
    const f = nova();
    f.guardarArquivoSemTipo('frente.jpg', agora);
    f.guardarArquivoSemTipo('verso.jpg', agora);
    f.anexarDocumento('car', 'car.pdf', agora);
    expect(f.arquivosSemTipo).toEqual(['frente.jpg', 'verso.jpg']);
    f.classificarArquivosSemTipo('identidade', agora);
    expect(identidade(f)?.anexos).toEqual(['frente.jpg', 'verso.jpg']);
    expect(f.arquivosSemTipo).toEqual([]);
  });

  it('lê a ficha gravada no formato antigo, com um arquivo só', () => {
    const foto: Partial<FotoDaFicha> & Pick<FotoDaFicha, 'documentos'> = nova().foto();
    delete foto.checklist;
    const antiga = {
      ...foto,
      arquivoSemTipo: 'solto.jpg',
      documentos: foto.documentos.map((d) =>
        d.tipo === 'identidade' ? { ...d, anexo: 'frente.jpg' } : d,
      ),
    };
    const f = FichaFamilia.restaurar(antiga as FotoDaFicha);
    expect(identidade(f)).toMatchObject({ anexos: ['frente.jpg'] });
    expect(identidade(f)).not.toHaveProperty('anexo');
    expect(f.arquivosSemTipo).toEqual(['solto.jpg']);
  });
});
