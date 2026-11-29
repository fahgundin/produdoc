import { COLUNAS_DO_CSV_DA_FICHA } from '@produdoc/contratos';
import {
  catalogoInicialDeMT,
  exportacaoDaFicha,
  FichaFamilia,
  type FichaParaExportacao,
} from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { GeradorDeCsv } from '../src/adaptadores/saida/exportacao/csv';
import { GeradorDePdf } from '../src/adaptadores/saida/exportacao/pdf';
import { paginasDoPdf, semEspacos, textoDoPdf } from './texto-do-pdf';

// 02:30 em UTC ainda é 28/11, 22:30, em Mato Grosso.
const AGORA = new Date('2026-11-29T02:30:00Z');

const novaFicha = (nome = 'Maria Exemplo', preparar: (f: FichaFamilia) => void = () => {}) => {
  const ficha = FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: nome,
    telefone: '65999990001',
    cpf: '52998224725',
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'whatsapp',
    agora: AGORA,
  });
  const { requisitos, modelo } = catalogoInicialDeMT(AGORA);
  ficha.montarChecklist(modelo, requisitos, AGORA);
  preparar(ficha);
  return exportacaoDaFicha(ficha, AGORA);
};

const completa = (f: FichaFamilia) => {
  const conferir = f.registrarDado.bind(f);
  conferir('areaHectares', 1234.5, 'intermediario', AGORA);
  conferir('tipoDePosse', 'propria', 'intermediario', AGORA);
  conferir('atividades', ['pecuaria-de-leite', 'horticultura'], 'intermediario', AGORA);
  conferir('rendaAnualEstimada', 12000, 'intermediario', AGORA);
  conferir('linhaDeCredito', 'pronaf-custeio', 'intermediario', AGORA);
  conferir(
    'membros',
    [
      {
        nome: 'João Exemplo',
        parentesco: 'conjuge',
        idade: 66,
        dataNascimento: '1960-03-05',
        cpf: '11144477735',
      },
      { nome: 'Rita Exemplo', parentesco: 'filho-ou-filha' },
    ],
    'intermediario',
    AGORA,
  );
  f.registrarDado('comunidade', 'Segredo em rascunho', 'audio', AGORA);
  f.atualizarDocumento('cpf', 'conferido', AGORA);
  f.atualizarDocumento('car', 'irregular', AGORA, 'CAR suspenso');
  f.dispensarItem('caf', 'Família dispensada', AGORA, 'tecnica');
};

const csv = async (ficha: FichaParaExportacao) =>
  new TextDecoder('utf-8', { ignoreBOM: true }).decode(await new GeradorDeCsv().gerar(ficha));

/** Leitor mínimo de CSV com `;` e campos sempre entre aspas: confere o escape de volta. */
const linhas = (texto: string) =>
  [...texto.slice(1).matchAll(/((?:"(?:[^"]|"")*";?)+)\r\n/g)].map(([, linha]) =>
    [...linha!.matchAll(/"((?:[^"]|"")*)"/g)].map((c) => c[1]!.replaceAll('""', '"')),
  );

describe('CSV da ficha', () => {
  it('tem BOM, colunas na ordem do contrato e as mesmas colunas com ficha vazia ou cheia', async () => {
    for (const ficha of [novaFicha(), novaFicha('Maria Exemplo', completa)]) {
      const texto = await csv(ficha);
      expect(texto.startsWith('\uFEFF"Seção";"Grupo";"Campo"')).toBe(true);
      const todas = linhas(texto);
      expect(todas[0]).toEqual([...COLUNAS_DO_CSV_DA_FICHA]);
      expect(todas.every((l) => l.length === COLUNAS_DO_CSV_DA_FICHA.length)).toBe(true);
    }
  });

  it('usa rótulos em português, formato brasileiro e marca o que está pendente sem o valor', async () => {
    const texto = await csv(novaFicha('Maria Exemplo', completa));
    const todas = linhas(texto).map((l) => l.join('|'));
    const conferido = 'Conferido pelo intermediário';
    for (const esperada of [
      'Identificação||Nome do responsável|Maria Exemplo|||',
      'Identificação||CPF|***.982.247-**|||',
      'Identificação||Telefone|(65) 99999-0001|||',
      'Identificação||Documento CPF||Conferido||',
      'Identificação||Documento RG / CNH||Pendente||',
      'Dados da família e da propriedade||Comunidade||Pendente||',
      `Dados da família e da propriedade||Área (ha)|1.234,5|${conferido}||`,
      `Dados da família e da propriedade||Tipo de posse|Própria|${conferido}||`,
      `Dados da família e da propriedade||Atividades produtivas|Pecuária de leite, Horticultura|${conferido}||`,
      `Dados da família e da propriedade||Renda anual estimada (R$)|12.000,00|${conferido}||`,
      `Dados da família e da propriedade||Linha de crédito|Pronaf custeio|${conferido}||`,
      'Dados da família e da propriedade||O que quer fazer com o crédito||Pendente||',
      `Dados da família e da propriedade||Membros da família|2 pessoas|${conferido}||`,
      `Membros da família|Membro 1|Parentesco|Cônjuge|${conferido}||`,
      `Membros da família|Membro 1|Data de nascimento|05/03/1960|${conferido}||`,
      `Membros da família|Membro 1|CPF|***.444.777-**|${conferido}||`,
      `Membros da família|Membro 2|CPF|Não informado|${conferido}||`,
      'Checklist de documentos||Prontidão documental|1 de 6 itens exigidos conferidos|||',
      'Checklist de documentos|2. Enquadramento|CAF||Dispensado|Ministério do Desenvolvimento Agrário (MDA); em Mato Grosso, Empaer|Motivo da dispensa: Família dispensada',
      'Checklist de documentos|4. Ambiental|CAR||Irregular|Sicar (Serviço Florestal Brasileiro)|CAR suspenso',
      'Exportação||Data e hora (horário de Cuiabá)|28/11/2026 às 22:30|||',
    ]) {
      expect(todas).toContain(esperada);
    }
    expect(texto).not.toContain('Segredo');
    expect(texto).not.toMatch(/52998224725|11144477735/);
  });

  it('distingue documento fora do checklist, membros vazios e dado marcado para perguntar', async () => {
    const ficha = FichaFamilia.criar({
      id: 'f2',
      nomeResponsavel: 'Sem Checklist',
      telefone: '6599990001',
      municipio: '',
      uf: 'MT',
      origem: 'painel',
      agora: AGORA,
    });
    ficha.registrarDado('membros', [], 'intermediario', AGORA);
    ficha.registrarDado('comunidade', 'Comunidade Exemplo', 'intermediario', AGORA);
    ficha.marcarDadoParaPerguntar('comunidade', AGORA);
    const todas = linhas(await csv(exportacaoDaFicha(ficha, AGORA))).map((l) => l.join('|'));
    for (const esperada of [
      'Identificação||CPF|Não informado|||',
      'Identificação||Telefone|(65) 9999-0001|||',
      'Identificação||Município|Não informado|||',
      'Identificação||Documento CPF||Requisito padrão não está no checklist desta ficha||',
      'Identificação||Documento RG / CNH||Requisito padrão não está no checklist desta ficha||',
      'Dados da família e da propriedade||Membros da família|Nenhum|Conferido pelo intermediário||',
      'Dados da família e da propriedade||Comunidade|Comunidade Exemplo|Conferido pelo intermediário, marcado para perguntar de novo||',
      'Checklist de documentos||Prontidão documental|Nenhum item exigido neste checklist|||',
    ]) {
      expect(todas).toContain(esperada);
    }
  });

  it('escapa aspas, separador e quebras de linha', async () => {
    const objetivo = 'Comprar "ração"; ampliar o curral,\ncercar o pasto';
    const texto = await csv(
      novaFicha('Maria Exemplo', (f) =>
        f.registrarDado('objetivo', objetivo, 'intermediario', AGORA),
      ),
    );
    expect(linhas(texto).find((l) => l[2] === 'O que quer fazer com o crédito')?.[3]).toBe(
      objetivo,
    );
  });

  it.each(['=HYPERLINK("http://exemplo.org")', '+55 65', '-1+1', '@soma', '＝1+1', '\u0000=1+1'])(
    'neutraliza a fórmula de planilha em %j',
    async (perigoso) => {
      const texto = await csv(novaFicha(perigoso));
      const nome = linhas(texto).find((l) => l[2] === 'Nome do responsável')?.[3];
      expect(nome?.startsWith("'")).toBe(true);
    },
  );

  it.each(['\tx', '\r=1', '  =1+1'])(
    'neutraliza também depois de tab, CR ou espaço (%j)',
    async (perigoso) => {
      const ficha = novaFicha('Maria Exemplo', (f) =>
        f.atualizarDocumento('car', 'irregular', AGORA, 'ok'),
      );
      const texto = await csv({
        ...ficha,
        identificacao: { ...ficha.identificacao, nomeResponsavel: perigoso },
      });
      expect(texto).toContain(`"'${perigoso}"`);
    },
  );
});

describe('PDF da ficha', () => {
  const gerar = (ficha: FichaParaExportacao) => new GeradorDePdf().gerar(ficha);

  it('traz identificação, dados, checklist e data, com acentos e sem o que não foi conferido', async () => {
    const pdf = await gerar(novaFicha('Conceição Araújo Exemplo', completa));
    expect(Buffer.from(pdf.subarray(0, 5)).toString()).toBe('%PDF-');
    const texto = textoDoPdf(pdf);
    for (const esperado of [
      'Ficha cadastral da família',
      'Exportada em 28/11/2026 às 22:30 (horário de Cuiabá)',
      'Conceição Araújo Exemplo',
      '***.982.247-**',
      'Documento CPF: Conferido',
      'Comunidade: Pendente',
      'Área (ha): 1.234,5',
      'João Exemplo',
      'Prontidão documental: 1 de 6 itens exigidos conferidos',
      '1. Pessoais',
      'Órgão emissor: Receita Federal',
      'Observação: CAR suspenso',
      'CAF: DispensadoÓrgão emissor: Ministério do Desenvolvimento Agrário (MDA); em Mato Grosso, EmpaerMotivo da dispensa:',
      'Página 1 de',
    ]) {
      expect(texto).toContain(semEspacos(esperado));
    }
    expect(texto).not.toContain('Segredo');
    expect(texto).not.toContain('52998224725');
  });

  it('CPF em algarismos de largura total não vira um CPF legível no PDF', async () => {
    const escrito = '11144477735'.replace(/\d/g, (d) => String.fromCodePoint(0xff10 + Number(d)));
    const texto = textoDoPdf(await gerar(novaFicha(`Maria ${escrito}`)));
    expect(texto).toContain('Maria***.444.777-**');
    expect(texto).not.toContain('11144477735');
  });

  it('caractere fora da fonte vira substituto, sem derrubar nem corromper o resto', async () => {
    const texto = textoDoPdf(await gerar(novaFicha('Zé 🌽👨‍👩‍👧 da Roça ✔️ Wōjcik 中 “aspas” – €')));
    expect(texto).toContain(semEspacos('Zé ?? da Roça ? Wojcik ? “aspas” – €'));
    expect(texto).toContain('Telefone:(65)99999-0001');
  });

  it('quebra textos longos e continua em outras páginas, numeradas, sem perder o fim', async () => {
    const longo = `${'Ampliar a produção de mandioca e hortaliças da família. '.repeat(250)}FIM-DO-OBJETIVO`;
    const pdf = await gerar(
      novaFicha('Maria Exemplo', (f) => {
        f.registrarDado('objetivo', longo, 'intermediario', AGORA);
        f.registrarDado('comunidade', 'x'.repeat(400), 'intermediario', AGORA);
      }),
    );
    const paginas = paginasDoPdf(pdf);
    expect(paginas).toBeGreaterThan(2);
    const texto = textoDoPdf(pdf);
    expect(texto).toContain('FIM-DO-OBJETIVO');
    expect(texto).toContain('x'.repeat(400));
    expect(texto).toContain(`Página${paginas}de${paginas}`);
    expect(texto).toContain('Consultadeembargo(Ibama)');
  });
});
