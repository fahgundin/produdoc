import { catalogoInicialDeMT } from '../checklist/catalogo-inicial';
import { describe, expect, it } from 'vitest';
import { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { FichaFamilia, type FotoDaFicha } from './ficha-familia';
import { MUNICIPIOS_DE_MT, ehMunicipioDeMT } from './municipios-de-mt';
import {
  indicadorDe,
  montarRelatorio,
  temCamposMinimos,
  verificacoesDeterministicas,
  type ItemDoRelatorio,
} from './validacao';

const AGORA = new Date('2026-11-28T12:00:00Z');

const ficha = (extra: Partial<Parameters<typeof FichaFamilia.criar>[0]> = {}) => {
  const f = FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Maria Exemplo',
    telefone: '65999990901',
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'whatsapp',
    agora: AGORA,
    ...extra,
  });
  const { modelo, requisitos } = catalogoInicialDeMT(f.criadaEm);
  f.montarChecklist(modelo, requisitos, f.criadaEm);
  return f;
};

const completa = (extra: Partial<Parameters<typeof FichaFamilia.criar>[0]> = {}) => {
  const f = ficha(extra);
  f.registrarDado('areaHectares', 12, 'audio', AGORA);
  f.registrarDado('tipoDePosse', 'propria', 'audio', AGORA);
  f.registrarDado('atividades', ['horticultura'], 'audio', AGORA);
  return f;
};

const por = (itens: ItemDoRelatorio[], assunto: string) =>
  itens.filter((i) => i.assunto === assunto);

describe('verificacoesDeterministicas (bateria de fichas fictícias)', () => {
  it('ficha completa e coerente: tudo ok', () => {
    const itens = verificacoesDeterministicas(completa({ cpf: '52998224725' }).foto());
    expect(itens.every((i) => i.situacao === 'ok')).toBe(true);
    expect(indicadorDe(itens)).toBe('pronto');
    expect(por(itens, 'cpf')[0]?.situacao).toBe('ok');
    expect(itens.every((i) => i.origem === 'verificacao' && i.evidencia && i.justificativa)).toBe(
      true,
    );
  });

  it('falta posse', () => {
    const f = ficha();
    f.registrarDado('areaHectares', 5, 'texto', AGORA);
    f.registrarDado('atividades', ['avicultura'], 'texto', AGORA);
    const itens = verificacoesDeterministicas(f.foto());
    expect(por(itens, 'tipoDePosse')).toMatchObject([{ situacao: 'faltando' }]);
    expect(indicadorDe(itens)).toBe('precisa-de-atencao');
  });

  it('área inválida (foto adulterada: a ficha viva já recusa zero)', () => {
    const foto = completa().foto();
    const area = foto.dadosCadastrais.areaHectares!;
    const comArea = (valor: number): typeof foto => ({
      ...foto,
      dadosCadastrais: { ...foto.dadosCadastrais, areaHectares: { ...area, valor } },
    });
    expect(por(verificacoesDeterministicas(comArea(0)), 'areaHectares')).toMatchObject([
      { situacao: 'inconsistente', justificativa: expect.stringContaining('maior que zero') },
    ]);
    expect(por(verificacoesDeterministicas(comArea(Number.NaN)), 'areaHectares')[0]?.situacao).toBe(
      'inconsistente',
    );
  });

  it('CPF inválido: aponta sem repetir os dígitos', () => {
    const foto = { ...completa().foto(), cpf: '11111111112' };
    const itens = verificacoesDeterministicas(foto);
    expect(por(itens, 'cpf')).toMatchObject([{ situacao: 'inconsistente' }]);
    expect(JSON.stringify(itens)).not.toContain('11111111112');
  });

  it('CPF de membro inválido', () => {
    const foto = completa().foto();
    foto.dadosCadastrais.membros = {
      valor: [
        { nome: 'João Exemplo', parentesco: 'conjuge', cpf: '12345678900' },
        { nome: 'Ana Exemplo', parentesco: 'filho-ou-filha', cpf: '52998224725' },
        { nome: 'Sem Cpf', parentesco: 'outro' },
      ],
      origem: 'audio',
      confirmacao: 'rascunho',
      registradoEm: AGORA,
      historico: [],
    };
    const itens = verificacoesDeterministicas(foto);
    expect(por(itens, 'membros')).toMatchObject([
      { situacao: 'inconsistente', evidencia: '1 membro(s) com CPF inválido' },
    ]);
    expect(JSON.stringify(itens)).not.toContain('12345678900');
  });

  it('campo com precisaRevisao: perguntar ao agricultor, até ele confirmar', () => {
    const f = completa();
    f.registrarDado('areaHectares', 30, 'audio', AGORA, { precisaRevisao: true });
    f.registrarDado('comunidade', 'Capão Exemplo', 'texto', AGORA, { precisaRevisao: true });
    let itens = verificacoesDeterministicas(f.foto());
    expect(por(itens, 'areaHectares')).toMatchObject([
      { situacao: 'perguntar-ao-agricultor', evidencia: expect.stringContaining('30 hectares') },
    ]);
    expect(por(itens, 'comunidade')[0]?.situacao).toBe('perguntar-ao-agricultor');
    f.confirmarDado('areaHectares', 'agricultor', AGORA);
    itens = verificacoesDeterministicas(f.foto());
    expect(por(itens, 'areaHectares')[0]?.situacao).toBe('ok');
  });

  it('campo opcional presente e sem dúvida não gera item', () => {
    const f = completa();
    f.registrarDado('rendaAnualEstimada', 20000, 'texto', AGORA);
    expect(por(verificacoesDeterministicas(f.foto()), 'rendaAnualEstimada')).toEqual([]);
  });

  it('mostra cada tipo de campo na evidência', () => {
    const f = completa();
    f.registrarDado('rendaAnualEstimada', 20000, 'texto', AGORA, { precisaRevisao: true });
    f.registrarDado('membros', [{ nome: 'João Exemplo', parentesco: 'conjuge' }], 'texto', AGORA, {
      precisaRevisao: true,
    });
    f.registrarDado('atividades', ['horticultura', 'avicultura'], 'texto', AGORA, {
      precisaRevisao: true,
    });
    const itens = verificacoesDeterministicas(f.foto());
    expect(por(itens, 'rendaAnualEstimada')[0]?.evidencia).toContain('R$ 20000 por ano');
    expect(por(itens, 'membros')[0]?.evidencia).toContain('1 pessoa(s) citada(s)');
    expect(por(itens, 'membros')[0]?.evidencia).not.toContain('João');
    expect(por(itens, 'atividades')[0]?.evidencia).toContain('horticultura, avicultura');
  });

  describe('município', () => {
    it('fora de MT (município inexistente no estado)', () => {
      const itens = verificacoesDeterministicas(completa({ municipio: 'Goiânia' }).foto());
      expect(por(itens, 'municipio')).toMatchObject([
        { situacao: 'inconsistente', evidencia: 'Município: Goiânia' },
      ]);
    });

    it('UF diferente de MT', () => {
      const itens = verificacoesDeterministicas(completa({ uf: 'GO' }).foto());
      expect(por(itens, 'municipio')).toMatchObject([
        { situacao: 'inconsistente', evidencia: 'UF: GO' },
      ]);
    });

    it('vazio: faltando (a ficha do WhatsApp nasce sem município)', () => {
      const itens = verificacoesDeterministicas(completa({ municipio: '' }).foto());
      expect(por(itens, 'municipio')[0]?.situacao).toBe('faltando');
    });

    it('ignora acento e caixa', () => {
      expect(ehMunicipioDeMT('CACERES')).toBe(true);
      expect(ehMunicipioDeMT("  conquista   d'oeste ")).toBe(true);
      expect(ehMunicipioDeMT('Campinas')).toBe(false);
      expect(MUNICIPIOS_DE_MT).toHaveLength(142);
    });
  });

  it('documento irregular vira inconsistência, com a observação como evidência', () => {
    const f = completa();
    f.atualizarDocumento('car', 'irregular', AGORA, 'CAR com notificação pendente');
    expect(por(verificacoesDeterministicas(f.foto()), 'documentos')).toMatchObject([
      { situacao: 'inconsistente', evidencia: 'CAR com notificação pendente' },
    ]);
    const foto = f.foto();
    foto.checklist.itens = foto.checklist.itens.map((d) => {
      const resto = { ...d };
      delete resto.observacao;
      return resto;
    });
    expect(por(verificacoesDeterministicas(foto), 'documentos')[0]?.evidencia).toBe(
      'Sem observação',
    );
    f.dispensarItem('car', 'Dispensa de teste', AGORA, 'tec');
    f.acrescentarItemAvulso(
      { id: 'termo', nome: 'Termo', nomeSimples: 'o termo', camada: 3 },
      AGORA,
      'tec',
    );
    f.atualizarDocumento('termo', 'irregular', AGORA, 'Termo incompleto');
    expect(por(verificacoesDeterministicas(f.foto()), 'documentos')).toMatchObject([
      { evidencia: 'Termo incompleto' },
    ]);
  });
});

describe('montarRelatorio', () => {
  const ok = (assunto: ItemDoRelatorio['assunto']): ItemDoRelatorio => ({
    assunto,
    situacao: 'ok',
    justificativa: 'j',
    evidencia: 'e',
    origem: 'verificacao',
  });

  it('o achado do agente substitui o ok das verificações sobre o mesmo assunto e nunca remove outros', () => {
    const achado: ItemDoRelatorio = {
      assunto: 'tipoDePosse',
      situacao: 'inconsistente',
      justificativa: 'Disse que arrenda',
      evidencia: '"arrendo a terra"',
      origem: 'agente',
    };
    const r = montarRelatorio([ok('tipoDePosse'), ok('municipio')], [achado], 'regras-v1', AGORA);
    expect(r.itens).toEqual([ok('municipio'), achado]);
    expect(r.indicador).toBe('precisa-de-atencao');
    expect(r.validador).toBe('regras-v1');
  });

  it('sem achados é pronto; ok do agente não derruba o ok', () => {
    const r = montarRelatorio(
      [ok('municipio')],
      [{ ...ok('areaHectares'), origem: 'agente' }],
      'v',
      AGORA,
    );
    expect(r.indicador).toBe('pronto');
    expect(r.itens).toHaveLength(2);
  });

  it('um faltando das verificações segue valendo mesmo com ok do agente', () => {
    const falta: ItemDoRelatorio = { ...ok('tipoDePosse'), situacao: 'faltando' };
    const r = montarRelatorio([falta], [{ ...ok('tipoDePosse'), origem: 'agente' }], 'v', AGORA);
    expect(r.itens).toHaveLength(2);
    expect(r.indicador).toBe('precisa-de-atencao');
  });
});

describe('temCamposMinimos', () => {
  it('exige área, posse e atividades', () => {
    expect(temCamposMinimos(ficha().dados)).toBe(false);
    expect(temCamposMinimos(completa().dados)).toBe(true);
  });
});

describe('relatório na ficha', () => {
  const emValidacao = () => {
    const f = completa();
    f.mudarEtapa('em-validacao', 'sistema', AGORA);
    return f;
  };
  const relatorio = () =>
    montarRelatorio(verificacoesDeterministicas(emValidacao().foto()), [], 'regras-v1', AGORA);

  it('só entra enquanto a ficha está em validação', () => {
    expect(() => completa().registrarValidacao(relatorio(), AGORA)).toThrow(ErroDeDominio);
    const f = emValidacao();
    f.registrarValidacao(relatorio(), new Date('2026-11-28T13:00:00Z'));
    expect(f.validacao?.validador).toBe('regras-v1');
    expect(f.atualizadaEm).toEqual(new Date('2026-11-28T13:00:00Z'));
  });

  it('não mexe nos dados nem na etapa', () => {
    const f = emValidacao();
    const antes = JSON.stringify(f.dados.foto());
    f.registrarValidacao(relatorio(), AGORA);
    expect(JSON.stringify(f.dados.foto())).toBe(antes);
    expect(f.etapa).toBe('em-validacao');
  });

  it('sobrevive à foto e à restauração; foto antiga sem relatório continua válida', () => {
    const f = emValidacao();
    f.registrarValidacao(relatorio(), AGORA);
    const foto = f.foto();
    const volta = FichaFamilia.restaurar(JSON.parse(JSON.stringify(foto), reviver));
    expect(volta.validacao).toEqual(f.validacao);
    // a foto é cópia: alterar não altera a ficha
    foto.validacao!.itens[0]!.justificativa = 'adulterada';
    expect(f.validacao!.itens[0]!.justificativa).not.toBe('adulterada');

    const antiga: FotoDaFicha = { ...f.foto() };
    delete antiga.validacao;
    expect(FichaFamilia.restaurar(antiga).validacao).toBeUndefined();
    expect(Object.keys(FichaFamilia.restaurar(antiga).foto())).not.toContain('validacao');
  });
});

/** Como o repositório PostgreSQL devolve as datas do JSONB. */
function reviver(chave: string, valor: unknown) {
  return /Em$|^em$/.test(chave) && typeof valor === 'string' ? new Date(valor) : valor;
}
