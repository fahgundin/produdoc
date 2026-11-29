import {
  FUSO_DO_PROJETO,
  type CampoExportado,
  type FichaParaExportacao,
  type ItemExportado,
  type MembroExportado,
} from '@produdoc/dominio';

/**
 * Conteúdo do arquivo exportado já em português e em formato brasileiro, comum ao PDF e ao CSV.
 * Só traduz o que o domínio entregou: nenhuma regra de o que sai mora aqui.
 */
export interface Linha {
  /** Agrupa linhas da seção (o membro da família, a camada do checklist). */
  grupo?: string;
  campo: string;
  valor?: string;
  situacao?: string;
  orgaoEmissor?: string;
  observacao?: string;
}

export interface Secao {
  titulo: string;
  linhas: Linha[];
  /**
   * Cada grupo é um bloco só (um membro): no PDF não se parte entre páginas nem repete a situação, que
   * já está na linha do campo.
   */
  grupoEmBloco?: boolean;
}

type Campo = CampoExportado['campo'];
type Valor<C extends Campo> = Extract<CampoExportado, { campo: C; conferido: true }>['valor'];

const NAO_INFORMADO = 'Não informado';
const CONFERIDO = 'Conferido pelo intermediário';
const PENDENTE = 'Pendente';
export const DISPENSADO = 'Dispensado';

const ROTULO_CAMPO: Record<Campo, string> = {
  comunidade: 'Comunidade',
  areaHectares: 'Área (ha)',
  tipoDePosse: 'Tipo de posse',
  atividades: 'Atividades produtivas',
  rendaAnualEstimada: 'Renda anual estimada (R$)',
  linhaDeCredito: 'Linha de crédito',
  objetivo: 'O que quer fazer com o crédito',
  membros: 'Membros da família',
};

const POSSE: Record<Valor<'tipoDePosse'>, string> = {
  propria: 'Própria',
  arrendada: 'Arrendada',
  parceria: 'Parceria',
  comodato: 'Comodato',
  posse: 'Posse',
  assentamento: 'Assentamento',
};

const ATIVIDADE: Record<Valor<'atividades'>[number], string> = {
  'lavoura-temporaria': 'Lavoura temporária',
  'lavoura-permanente': 'Lavoura permanente',
  horticultura: 'Horticultura',
  fruticultura: 'Fruticultura',
  'pecuaria-de-leite': 'Pecuária de leite',
  'pecuaria-de-corte': 'Pecuária de corte',
  avicultura: 'Avicultura',
  suinocultura: 'Suinocultura',
  piscicultura: 'Piscicultura',
  apicultura: 'Apicultura',
  extrativismo: 'Extrativismo',
  agroindustria: 'Agroindústria',
  outra: 'Outra',
};

const PARENTESCO: Record<MembroExportado['parentesco'], string> = {
  responsavel: 'Responsável',
  conjuge: 'Cônjuge',
  'filho-ou-filha': 'Filho ou filha',
  'pai-ou-mae': 'Pai ou mãe',
  outro: 'Outro',
};

const SITUACAO: Record<ItemExportado['situacao'], string> = {
  pendente: PENDENTE,
  enviado: 'Enviado, a conferir',
  conferido: 'Conferido',
  irregular: 'Irregular',
};

const CAMADA: Record<ItemExportado['camada'], string> = {
  1: 'Pessoais',
  2: 'Enquadramento',
  3: 'Terra',
  4: 'Ambiental',
};

const capitalizar = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const VALOR: { [C in Campo]: (v: Valor<C>) => string } = {
  comunidade: (v) => v,
  areaHectares: (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 20 }),
  tipoDePosse: (v) => POSSE[v],
  atividades: (v) => v.map((a) => ATIVIDADE[a]).join(', '),
  rendaAnualEstimada: (v) =>
    v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  linhaDeCredito: (v) => capitalizar(v.replaceAll('-', ' ')),
  objetivo: (v) => v,
  membros: (v) =>
    v.length === 0 ? 'Nenhum' : `${v.length} ${v.length === 1 ? 'pessoa' : 'pessoas'}`,
};

/** AAAA-MM-DD → DD/MM/AAAA, sem passar por fuso. */
const dataSimples = (iso: string) => iso.split('-').reverse().join('/');

export const dataEHora = (data: Date) => {
  const formatar = (opcoes: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO_DO_PROJETO, ...opcoes }).format(data);
  return `${formatar({ dateStyle: 'short' })} às ${formatar({ timeStyle: 'short' })}`;
};

const telefone = (digitos: string) => digitos.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');

const situacaoDoItem = (i: ItemExportado) =>
  i.motivoDaDispensa ? DISPENSADO : SITUACAO[i.situacao];

const situacaoDoCampo = (c: CampoExportado) => {
  if (!c.conferido) return PENDENTE;
  return c.perguntarNovamente ? `${CONFERIDO}, marcado para perguntar de novo` : CONFERIDO;
};

const linhaDoCampo = (c: CampoExportado): Linha => ({
  campo: ROTULO_CAMPO[c.campo],
  ...(c.conferido ? { valor: (VALOR[c.campo] as (v: unknown) => string)(c.valor) } : {}),
  situacao: situacaoDoCampo(c),
});

const linhasDosMembros = (dados: FichaParaExportacao['dados']): Linha[] =>
  dados.flatMap((c) => {
    if (c.campo !== 'membros' || !c.conferido) return [];
    return c.valor.flatMap((m, i) =>
      [
        ['Nome', m.nome],
        ['Parentesco', PARENTESCO[m.parentesco]],
        ['Idade', m.idade === undefined ? NAO_INFORMADO : `${m.idade} anos`],
        ['Data de nascimento', m.dataNascimento ? dataSimples(m.dataNascimento) : NAO_INFORMADO],
        ['CPF', m.cpfMascarado ?? NAO_INFORMADO],
      ].map(([campo, valor]) => ({
        grupo: `Membro ${i + 1}`,
        campo: campo!,
        valor: valor!,
        situacao: situacaoDoCampo(c),
      })),
    );
  });

export function secoesDaFicha({ identificacao: id, dados, checklist }: FichaParaExportacao) {
  const documento = (campo: string, item: ItemExportado | undefined): Linha => ({
    campo,
    situacao: item ? situacaoDoItem(item) : 'Requisito padrão não está no checklist desta ficha',
  });
  const { conferidos, exigidos } = checklist.prontidao;
  const membros = linhasDosMembros(dados);
  const secoes: Secao[] = [
    {
      titulo: 'Identificação',
      linhas: [
        { campo: 'Nome do responsável', valor: id.nomeResponsavel },
        { campo: 'CPF', valor: id.cpfMascarado ?? NAO_INFORMADO },
        { campo: 'Telefone', valor: telefone(id.telefone) },
        { campo: 'Município', valor: id.municipio || NAO_INFORMADO },
        { campo: 'UF', valor: id.uf },
        documento('Documento CPF', id.documentoCpf),
        documento('Documento RG / CNH', id.documentoIdentidade),
      ],
    },
    { titulo: 'Dados da família e da propriedade', linhas: dados.map(linhaDoCampo) },
    ...(membros.length
      ? [{ titulo: 'Membros da família', linhas: membros, grupoEmBloco: true }]
      : []),
    {
      titulo: 'Checklist de documentos',
      linhas: [
        {
          campo: 'Prontidão documental',
          valor: exigidos
            ? `${conferidos} de ${exigidos} itens exigidos conferidos`
            : 'Nenhum item exigido neste checklist',
        },
        ...checklist.itens.map((i) => ({
          grupo: `${i.camada}. ${CAMADA[i.camada]}`,
          campo: i.nome,
          situacao: situacaoDoItem(i),
          ...(i.orgaoEmissor ? { orgaoEmissor: i.orgaoEmissor } : {}),
          ...(i.motivoDaDispensa
            ? { observacao: `Motivo da dispensa: ${i.motivoDaDispensa}` }
            : i.observacao
              ? { observacao: i.observacao }
              : {}),
        })),
      ],
    },
  ];
  return secoes;
}
