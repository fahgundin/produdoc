import type { GeradorDeExportacao } from '@produdoc/aplicacao';
import type { FichaParaExportacao } from '@produdoc/dominio';
import PDFDocument from 'pdfkit';
import { DISPENSADO, dataEHora, secoesDaFicha, type Linha, type Secao } from './conteudo';

/** Além do ASCII imprimível e do Latin-1, o que a codificação WinAnsi das fontes padrão tem. */
const OUTROS_DA_FONTE = 'ƒ–—‘’‚“”„†‡•…€‰‹›ˆ™Œœ˜ŠšŸŽž';
const cabe = (c: string) =>
  c === '\n' ||
  (c >= ' ' && c <= '~') ||
  (c >= '\u00A0' && c <= '\u00FF' && c !== '\u00AD') ||
  OUTROS_DA_FONTE.includes(c);
const caracteres = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' });

/**
 * A biblioteca corrompe o que a fonte não tem (ex.: emoji no nome do perfil). Cada caractere assim
 * vira a letra sem o acento, quando existe, ou `?`.
 */
const paraFonte = (texto: string) =>
  Array.from(
    caracteres.segment(texto.normalize('NFC').replace(/\r\n?/g, '\n').replaceAll('\t', ' ')),
    ({ segment }) => {
      if ([...segment].every(cabe)) return segment;
      return [...segment.normalize('NFKD')].filter(cabe).join('') || '?';
    },
  ).join('');

const MARGEM = 50;
const NORMAL = 'Helvetica';
const NEGRITO = 'Helvetica-Bold';
const PRETO = '#1a1a1a';
const CINZA = '#555555';

interface Paragrafo {
  /** Começo em negrito, na mesma linha do texto. */
  rotulo?: string;
  texto: string;
  tamanho?: number;
  negrito?: boolean;
  cor?: string;
  recuo?: number;
}

type Documento = InstanceType<typeof PDFDocument>;

const largura = (doc: Documento, recuo = 0) => doc.page.width - 2 * MARGEM - recuo;

/** A entrelinha extra evita que o acento de uma linha encoste na de cima. */
const opcoesDe = (doc: Documento, p: Paragrafo) => ({
  width: largura(doc, p.recuo),
  lineGap: 1.5,
});

const altura = (doc: Documento, p: Paragrafo) =>
  doc
    .font(p.rotulo || p.negrito ? NEGRITO : NORMAL)
    .fontSize(p.tamanho ?? 10)
    .heightOfString(paraFonte(`${p.rotulo ?? ''}${p.texto}`), opcoesDe(doc, p));

const alturaDe = (doc: Documento, paragrafos: Paragrafo[]) =>
  paragrafos.reduce((soma, p) => soma + altura(doc, p), 0);

/**
 * Escreve um bloco que não deve se partir entre páginas (com `junto` de folga para o que vem depois).
 * Bloco maior que uma página segue o fluxo normal e continua na próxima.
 */
function bloco(doc: Documento, paragrafos: Paragrafo[], depois = 4, junto = 0) {
  const total = alturaDe(doc, paragrafos) + junto;
  const fim = doc.page.height - MARGEM;
  if (doc.y + total > fim && total <= fim - MARGEM) doc.addPage();
  for (const p of paragrafos) {
    const opcoes = opcoesDe(doc, p);
    doc.fontSize(p.tamanho ?? 10).fillColor(p.cor ?? PRETO);
    if (p.rotulo) {
      doc
        .font(NEGRITO)
        .text(paraFonte(p.rotulo), MARGEM + (p.recuo ?? 0), doc.y, {
          ...opcoes,
          continued: true,
        })
        .font(NORMAL)
        .text(paraFonte(p.texto));
    } else {
      doc
        .font(p.negrito ? NEGRITO : NORMAL)
        .text(paraFonte(p.texto), MARGEM + (p.recuo ?? 0), doc.y, opcoes);
    }
  }
  doc.y += depois;
}

const paragrafosDaLinha = (l: Linha, secao: Secao): Paragrafo[] => {
  const detalhes = [
    l.valor && !secao.grupoEmBloco ? l.situacao : undefined,
    l.orgaoEmissor && `Órgão emissor: ${l.orgaoEmissor}`,
    // O motivo da dispensa já vem apresentado.
    l.observacao && (l.situacao === DISPENSADO ? l.observacao : `Observação: ${l.observacao}`),
  ].filter((d): d is string => Boolean(d));
  const recuo = l.grupo ? 10 : 0;
  return [
    { rotulo: `${l.campo}: `, texto: l.valor ?? l.situacao ?? '', recuo },
    ...detalhes.map((texto) => ({ texto, tamanho: 8.5, cor: CINZA, recuo: recuo + 10 })),
  ];
};

function desenhar(doc: Documento, ficha: FichaParaExportacao) {
  bloco(doc, [{ texto: 'Ficha cadastral da família', tamanho: 18, negrito: true }]);
  bloco(doc, [
    {
      texto: `Exportada em ${dataEHora(ficha.geradaEm)} (horário de Cuiabá)`,
      tamanho: 9,
      cor: CINZA,
    },
    {
      texto:
        'Os dados da família e da propriedade só aparecem com valor depois de conferidos pelo intermediário.',
      tamanho: 9,
      cor: CINZA,
    },
  ]);
  for (const secao of secoesDaFicha(ficha)) {
    doc.y += 10;
    const primeira = secao.linhas[0];
    // Um título nunca fica sozinho no pé da página: leva junto a primeira linha (e o subtítulo).
    const comPrimeira = primeira ? alturaDe(doc, paragrafosDaLinha(primeira, secao)) + 30 : 0;
    bloco(doc, [{ texto: secao.titulo, tamanho: 13, negrito: true }], 2, comPrimeira);
    doc
      .moveTo(MARGEM, doc.y)
      .lineTo(doc.page.width - MARGEM, doc.y)
      .lineWidth(0.5)
      .strokeColor('#999999')
      .stroke();
    doc.y += 6;
    let grupo: string | undefined;
    for (const linha of secao.linhas) {
      if (linha.grupo && linha.grupo !== grupo) {
        grupo = linha.grupo;
        // O subtítulo leva junto a primeira linha ou, num grupo em bloco, o grupo todo.
        const acompanham = secao.grupoEmBloco
          ? secao.linhas.filter((l) => l.grupo === grupo)
          : [linha];
        const junto = acompanham.reduce(
          (soma, l) => soma + alturaDe(doc, paragrafosDaLinha(l, secao)) + 4,
          0,
        );
        bloco(doc, [{ texto: grupo, tamanho: 10.5, negrito: true }], 3, junto);
      }
      bloco(doc, paragrafosDaLinha(linha, secao));
    }
  }
}

function numerarPaginas(doc: Documento) {
  const { start, count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(start + i);
    // Escrever dentro da margem abriria outra página.
    doc.page.margins.bottom = 0;
    doc
      .font(NORMAL)
      .fontSize(8)
      .fillColor(CINZA)
      .text(`Página ${i + 1} de ${count}`, MARGEM, doc.page.height - 30, {
        width: largura(doc),
        align: 'right',
        lineBreak: false,
      });
  }
}

/** PDF A4 com as fontes padrão, que cobrem os acentos do português. */
export class GeradorDePdf implements GeradorDeExportacao {
  gerar(ficha: FichaParaExportacao): Promise<Uint8Array> {
    return new Promise((resolver, rejeitar) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: MARGEM,
        bufferPages: true,
        lang: 'pt-BR',
        displayTitle: true,
        info: { Title: 'Ficha cadastral da família', CreationDate: ficha.geradaEm },
      });
      const partes: Buffer[] = [];
      doc.on('data', (parte: Buffer) => partes.push(parte));
      doc.on('end', () => resolver(Buffer.concat(partes)));
      doc.on('error', rejeitar);
      desenhar(doc, ficha);
      numerarPaginas(doc);
      doc.end();
    });
  }
}
