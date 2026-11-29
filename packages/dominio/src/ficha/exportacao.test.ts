import { describe, expect, it } from 'vitest';
import { catalogoInicialDeMT } from '../checklist/catalogo-inicial';
import { NOMES_DOS_CAMPOS } from './dados-cadastrais';
import { exportacaoDaFicha } from './exportacao';
import { FichaFamilia } from './ficha-familia';

const AGORA = new Date('2026-11-28T12:00:00Z');

const novaFicha = (cpf?: string) =>
  FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Maria Exemplo',
    telefone: '65999990001',
    ...(cpf ? { cpf } : {}),
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'whatsapp',
    agora: AGORA,
  });

const comChecklist = (ficha: FichaFamilia) => {
  const { requisitos, modelo } = catalogoInicialDeMT(AGORA);
  ficha.montarChecklist(modelo, requisitos, AGORA);
  return ficha;
};

const campo = (ficha: FichaFamilia, nome: string) =>
  exportacaoDaFicha(ficha, AGORA).dados.find((d) => d.campo === nome);

/** Troca os algarismos pelos de outro bloco do Unicode, a partir do código do zero. */
const comOutrosDigitos = (texto: string, zero: number) =>
  texto.replace(/\d/g, (d) => String.fromCodePoint(zero + Number(d)));

describe('exportação da ficha: dados cadastrais', () => {
  it('traz todos os campos, sempre na mesma ordem, pendentes quando nunca preenchidos', () => {
    const { dados } = exportacaoDaFicha(novaFicha(), AGORA);
    expect(dados).toEqual(NOMES_DOS_CAMPOS.map((nome) => ({ campo: nome, conferido: false })));
  });

  it('só o que o intermediário conferiu sai com valor', () => {
    const ficha = novaFicha();
    ficha.registrarDado('comunidade', 'Comunidade Rascunho', 'audio', AGORA, {
      evidenciaDeAudio: { transcricao: 'transcrição secreta', referencia: 'audio-secreto.ogg' },
    });
    ficha.registrarDado('objetivo', 'Objetivo só do agricultor', 'texto', AGORA);
    ficha.confirmarDado('objetivo', 'agricultor', AGORA);
    ficha.registrarDado('areaHectares', 18, 'intermediario', AGORA);

    expect(campo(ficha, 'comunidade')).toEqual({ campo: 'comunidade', conferido: false });
    expect(campo(ficha, 'objetivo')).toEqual({ campo: 'objetivo', conferido: false });
    expect(campo(ficha, 'areaHectares')).toEqual({
      campo: 'areaHectares',
      conferido: true,
      valor: 18,
      perguntarNovamente: false,
    });
    const tudo = JSON.stringify(exportacaoDaFicha(ficha, AGORA));
    for (const proibido of ['Rascunho', 'só do agricultor', 'secreta', 'secreto']) {
      expect(tudo).not.toContain(proibido);
    }
  });

  it('não leva o histórico, a linha do tempo nem a transcrição de um dado conferido', () => {
    const ficha = novaFicha();
    ficha.registrarDado('comunidade', 'Valor Antigo', 'audio', AGORA, {
      evidenciaDeAudio: { transcricao: 'transcrição secreta' },
    });
    ficha.confirmarDado('comunidade', 'intermediario', AGORA);
    ficha.registrarDado('comunidade', 'Valor Novo', 'intermediario', AGORA);
    ficha.registrarMensagemRecebida(
      { texto: 'conversa privada', formato: 'texto', encaminhada: false },
      AGORA,
    );

    const tudo = JSON.stringify(exportacaoDaFicha(ficha, AGORA));
    expect(tudo).toContain('Valor Novo');
    for (const proibido of ['Valor Antigo', 'secreta', 'conversa privada']) {
      expect(tudo).not.toContain(proibido);
    }
  });

  it('avisa quando o dado conferido está marcado para perguntar de novo', () => {
    const ficha = novaFicha();
    ficha.registrarDado('areaHectares', 18, 'intermediario', AGORA);
    ficha.marcarDadoParaPerguntar('areaHectares', AGORA);
    expect(campo(ficha, 'areaHectares')).toMatchObject({
      conferido: true,
      perguntarNovamente: true,
    });
  });

  it('CPF sai sempre mascarado: do responsável, dos membros e o digitado em texto livre', () => {
    const ficha = comChecklist(
      FichaFamilia.criar({
        id: 'f1',
        nomeResponsavel: 'Maria 52998224725',
        telefone: '65999990001',
        cpf: '52998224725',
        municipio: 'Poconé 529.982.247-25',
        uf: 'MT',
        origem: 'whatsapp',
        agora: AGORA,
      }),
    );
    ficha.acrescentarItemAvulso(
      {
        id: 'avulso',
        nome: 'Declaração do CPF 111.444.777-35',
        nomeSimples: 'a declaração',
        camada: 4,
        orgaoEmissor: 'Órgão do CPF 11144477735',
      },
      AGORA,
      'tecnica',
    );
    ficha.registrarDado(
      'membros',
      [{ nome: 'João 111.444.777-35', parentesco: 'conjuge', idade: 66, cpf: '11144477735' }],
      'intermediario',
      AGORA,
    );
    ficha.registrarDado('objetivo', 'Meu CPF é 52998224725', 'intermediario', AGORA);
    ficha.atualizarDocumento('car', 'irregular', AGORA, 'CPF 529.982.247-25 divergente');
    ficha.dispensarItem('caf', 'Ver CPF 52998224725', AGORA, 'tecnica');

    const saida = exportacaoDaFicha(ficha, AGORA);
    expect(saida.identificacao).toMatchObject({
      cpfMascarado: '***.982.247-**',
      nomeResponsavel: 'Maria ***.982.247-**',
      municipio: 'Poconé ***.982.247-**',
    });
    const avulso = saida.checklist.itens.at(-1);
    expect(avulso?.nome).toBe('Declaração do CPF ***.444.777-**');
    expect(avulso?.orgaoEmissor).toBe('Órgão do CPF ***.444.777-**');
    expect(campo(ficha, 'membros')).toMatchObject({
      valor: [
        {
          nome: 'João ***.444.777-**',
          parentesco: 'conjuge',
          idade: 66,
          cpfMascarado: '***.444.777-**',
        },
      ],
    });
    expect(JSON.stringify(saida)).not.toMatch(/52998224725|11144477735|529\.982|111\.444/);
  });

  it.each([
    ['de largura total', comOutrosDigitos('529.982.247-25', 0xff10)],
    ['de largura total, sem pontuação', comOutrosDigitos('52998224725', 0xff10)],
    ['matemáticos em negrito', comOutrosDigitos('52998224725', 0x1d7ce)],
    [
      'em emoji de tecla',
      '52998224725'.replace(/\d/g, (d) => d + String.fromCodePoint(0xfe0f, 0x20e3)),
    ],
  ])('mascara o CPF escrito com algarismos %s', (_, escrito) => {
    const ficha = novaFicha();
    ficha.registrarDado('objetivo', `Meu CPF: ${escrito}`, 'intermediario', AGORA);
    expect(campo(ficha, 'objetivo')).toMatchObject({ valor: 'Meu CPF: ***.982.247-**' });
  });

  it.each([
    ['CPF 52998224725¹', 'CPF ***.982.247-**¹'],
    ['nº 3, 1ª via, CPF 529.982.247-25, 40 m²', 'nº 3, 1ª via, CPF ***.982.247-**, 40 m²'],
  ])('no CPF comum, mascara só os algarismos dele (%s)', (texto, esperado) => {
    const ficha = novaFicha();
    ficha.registrarDado('objetivo', texto, 'intermediario', AGORA);
    expect(campo(ficha, 'objetivo')).toMatchObject({ valor: esperado });
  });

  it.each([
    'Lote nº 3, 1ª gleba, 2º ramal, 40 m² de galpão',
    `Sem CPF: ${comOutrosDigitos('123', 0xff10)} sacas, nº 1ª m²`,
  ])('sem CPF, o texto sai exatamente como foi escrito (%s)', (texto) => {
    const ficha = novaFicha();
    ficha.registrarDado('objetivo', texto, 'intermediario', AGORA);
    expect(campo(ficha, 'objetivo')).toMatchObject({ valor: texto });
  });
});

describe('exportação da ficha: identificação e checklist', () => {
  it('a identificação sai sempre, com a situação dos documentos CPF e RG/CNH', () => {
    const ficha = comChecklist(novaFicha('52998224725'));
    ficha.atualizarDocumento('cpf', 'conferido', AGORA);
    const { identificacao, geradaEm } = exportacaoDaFicha(ficha, AGORA);
    expect(geradaEm).toBe(AGORA);
    expect(identificacao).toMatchObject({
      nomeResponsavel: 'Maria Exemplo',
      telefone: '5565999990001',
      municipio: 'Poconé',
      uf: 'MT',
      documentoCpf: { nome: 'CPF', situacao: 'conferido' },
      documentoIdentidade: { nome: 'RG / CNH', situacao: 'pendente' },
    });
  });

  it('sem o requisito no checklist, não presume situação; sem CPF, não inventa', () => {
    const { identificacao } = exportacaoDaFicha(novaFicha(), AGORA);
    expect(identificacao).not.toHaveProperty('documentoCpf');
    expect(identificacao).not.toHaveProperty('documentoIdentidade');
    expect(identificacao).not.toHaveProperty('cpfMascarado');
  });

  it('leva todos os itens, inclusive dispensados, e a prontidão documental', () => {
    const ficha = comChecklist(novaFicha());
    ficha.dispensarItem('identidade', 'Já consta no cadastro', AGORA, 'tecnica');
    ficha.atualizarDocumento('car', 'irregular', AGORA, 'CAR suspenso');
    ficha.anexarDocumento('comprovante-terra', 'arquivo-secreto.jpg', AGORA);

    const saida = exportacaoDaFicha(ficha, AGORA);
    expect(saida.checklist.itens).toHaveLength(7);
    expect(saida.identificacao.documentoIdentidade).toMatchObject({
      motivoDaDispensa: 'Já consta no cadastro',
    });
    expect(saida.checklist.itens.find((i) => i.nome === 'CAR')).toEqual({
      nome: 'CAR',
      camada: 4,
      orgaoEmissor: 'Sicar (Serviço Florestal Brasileiro)',
      situacao: 'irregular',
      observacao: 'CAR suspenso',
    });
    expect(saida.checklist.prontidao).toEqual(ficha.checklist.prontidao());
    expect(JSON.stringify(saida)).not.toContain('arquivo-secreto');
  });
});
