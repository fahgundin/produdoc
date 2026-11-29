import type { ItemDoChecklist, Prontidao } from '../checklist/checklist-da-ficha';
import { Cpf } from '../compartilhado/cpf';
import {
  NOMES_DOS_CAMPOS,
  type MembroDaFamilia,
  type NomeDoCampo,
  type ValoresCadastrais,
} from './dados-cadastrais';
import type { FichaFamilia } from './ficha-familia';

/** Datas do arquivo exportado são as de Mato Grosso (a mesma da linha do tempo do painel). */
export const FUSO_DO_PROJETO = 'America/Cuiaba';

export type MembroExportado = Omit<MembroDaFamilia, 'cpf'> & { readonly cpfMascarado?: string };

export type ValoresExportados = Omit<ValoresCadastrais, 'membros'> & { membros: MembroExportado[] };

/** Campo cadastral na exportação. Sem a conferência do intermediário, não há valor nenhum. */
export type CampoExportado = {
  [C in NomeDoCampo]:
    | { readonly campo: C; readonly conferido: false }
    | {
        readonly campo: C;
        readonly conferido: true;
        readonly valor: ValoresExportados[C];
        readonly perguntarNovamente: boolean;
      };
}[NomeDoCampo];

export type ItemExportado = Pick<
  ItemDoChecklist,
  'nome' | 'camada' | 'orgaoEmissor' | 'situacao' | 'observacao'
> & { readonly motivoDaDispensa?: string };

/** Tudo o que pode ir para o arquivo exportado (#22). O que não está aqui não sai. */
export interface FichaParaExportacao {
  readonly geradaEm: Date;
  /**
   * Não tem estado de conferência na ficha: sai sempre, ao lado da situação dos documentos CPF e
   * RG/CNH. Documento ausente aqui = o requisito padrão (id `cpf` ou `identidade`) não está no
   * checklist da ficha; pode haver um requisito próprio ou item avulso equivalente.
   */
  readonly identificacao: {
    readonly nomeResponsavel: string;
    readonly cpfMascarado?: string;
    readonly telefone: string;
    readonly municipio: string;
    readonly uf: string;
    readonly documentoCpf?: ItemExportado;
    readonly documentoIdentidade?: ItemExportado;
  };
  /** Todos os campos, sempre na mesma ordem. */
  readonly dados: readonly CampoExportado[];
  readonly checklist: { readonly itens: readonly ItemExportado[]; readonly prontidao: Prontidao };
}

/**
 * Texto livre pode trazer um CPF digitado: nunca sai aberto. Também contam os algarismos de
 * compatibilidade do Unicode (largura total, matemáticos) e os seguidos de marcas (emoji de tecla), que
 * o arquivo pode mostrar como algarismos comuns. O texto só é normalizado quando isso revela um CPF:
 * normalizar sempre trocaria "º", "ª" e "m²". O CPF comum é mascarado antes, para a normalização não
 * juntar a ele um algarismo vizinho (ex.: nota "¹") e deixá-lo passar.
 */
const limpo = (texto: string) => {
  const mascarado = Cpf.mascararEmTexto(texto);
  const comum = mascarado.normalize('NFKC').replace(/(?<=\d)\p{M}+/gu, '');
  const revelado = Cpf.mascararEmTexto(comum);
  return revelado === comum ? mascarado : revelado;
};

const item = (i: ItemDoChecklist): ItemExportado => ({
  nome: limpo(i.nome),
  camada: i.camada,
  situacao: i.situacao,
  ...(i.orgaoEmissor ? { orgaoEmissor: limpo(i.orgaoEmissor) } : {}),
  ...(i.observacao ? { observacao: limpo(i.observacao) } : {}),
  ...(i.dispensa ? { motivoDaDispensa: limpo(i.dispensa.motivo) } : {}),
});

const membro = ({ cpf, nome, ...resto }: MembroDaFamilia): MembroExportado => ({
  ...resto,
  nome: limpo(nome),
  ...(cpf ? { cpfMascarado: cpf.mascarado() } : {}),
});

const valorSeguro = (valor: ValoresCadastrais[NomeDoCampo]) => {
  if (typeof valor === 'string') return limpo(valor);
  if (typeof valor === 'number') return valor;
  return valor.map((v) => (typeof v === 'string' ? v : membro(v)));
};

const campo = (ficha: FichaFamilia, nome: NomeDoCampo): CampoExportado => {
  const atual = ficha.dados.campo(nome);
  if (atual?.confirmacao !== 'confirmado-pelo-intermediario') {
    return { campo: nome, conferido: false };
  }
  return {
    campo: nome,
    conferido: true,
    valor: valorSeguro(atual.valor),
    perguntarNovamente: atual.perguntarNovamente === true,
  } as CampoExportado;
};

/**
 * Monta o conteúdo da exportação: só dados cadastrais conferidos pelo intermediário (sem histórico,
 * transcrição ou áudio), a identificação, o checklist e a prontidão documental. CPF sempre mascarado.
 */
export function exportacaoDaFicha(ficha: FichaFamilia, agora: Date): FichaParaExportacao {
  const documento = (id: 'cpf' | 'identidade') => {
    const encontrado = ficha.checklist.item(id);
    return encontrado ? item(encontrado) : undefined;
  };
  const documentoCpf = documento('cpf');
  const documentoIdentidade = documento('identidade');
  return {
    geradaEm: agora,
    identificacao: {
      nomeResponsavel: limpo(ficha.nomeResponsavel),
      ...(ficha.cpf ? { cpfMascarado: ficha.cpf.mascarado() } : {}),
      telefone: ficha.telefone.valor,
      municipio: limpo(ficha.municipio),
      uf: ficha.uf,
      ...(documentoCpf ? { documentoCpf } : {}),
      ...(documentoIdentidade ? { documentoIdentidade } : {}),
    },
    dados: NOMES_DOS_CAMPOS.map((nome) => campo(ficha, nome)),
    checklist: {
      itens: ficha.checklist.itens.map(item),
      prontidao: ficha.checklist.prontidao(),
    },
  };
}
