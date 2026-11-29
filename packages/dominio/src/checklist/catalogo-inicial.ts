import { ModeloDeChecklist } from './modelo-de-checklist';
import { Requisito, type DadosDoRequisito } from './requisito';

/**
 * Catálogo inicial (seed): os 7 documentos que antes eram fixos no código (camadas 1 a 4, ver PROJETO.md)
 * viram requisitos cadastrados e o modelo inicial de MT. A ordem dos ids é a ordem em que destravam o
 * crédito. É só o ponto de partida: depois do seed o catálogo é cadastrável pelo painel.
 *
 * CONTEÚDO CURADO: nomes simples e links precisam de revisão humana (AGENTS.md, seção 1).
 *
 * Quando uma pessoa revisar o conteúdo (#134), registre quem revisou usando `seed-inicial: <nome>` como
 * revisor: assim o `CarregarCatalogoInicial` reconhece o requisito como "só do seed" e o atualiza nos
 * bancos já criados, sem tocar no que uma pessoa mudou pelo painel (revisor diferente).
 */
export const REVISOR_DO_SEED = 'seed-inicial';
/** Quem revisou o conteúdo atual do seed (#134). Mantém o prefixo do seed. */
const REVISADO_POR = `${REVISOR_DO_SEED}: Guilherme Magalhães`;
export const ID_DO_MODELO_INICIAL_DE_MT = 'mt-documentos-basicos';

const DOCUMENTACAO_DO_PRONAF =
  'https://www.gov.br/pt-br/servicos/acessar-o-programa-nacional-de-fortalecimento-da-agricultura-familiar-pronaf';

const REQUISITOS_INICIAIS: readonly (DadosDoRequisito & { id: string })[] = [
  {
    id: 'cpf',
    nome: 'CPF',
    nomeSimples: 'o CPF',
    descricao: 'Cadastro de Pessoa Física do responsável pela família.',
    camada: 1,
    orgaoEmissor: 'Receita Federal',
    linkDeReferencia:
      'https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/cadastros/cpf',
    regras: [],
  },
  {
    id: 'identidade',
    nome: 'RG / CNH',
    nomeSimples: 'o RG ou a CNH',
    descricao: 'Documento de identidade com foto do responsável.',
    camada: 1,
    orgaoEmissor: 'Secretaria de Segurança Pública (RG) ou Detran (CNH)',
    linkDeReferencia: DOCUMENTACAO_DO_PRONAF,
    regras: [],
  },
  {
    id: 'comprovante-residencia',
    nome: 'Comprovante de residência',
    nomeSimples: 'um comprovante de endereço (conta de luz, por exemplo)',
    descricao: 'Comprovante de endereço em nome do responsável ou de familiar.',
    camada: 1,
    linkDeReferencia: DOCUMENTACAO_DO_PRONAF,
    regras: [],
  },
  {
    id: 'caf',
    nome: 'CAF',
    nomeSimples: 'o CAF (cadastro da agricultura familiar)',
    descricao: 'Cadastro Nacional da Agricultura Familiar, que enquadra a família no crédito.',
    camada: 2,
    orgaoEmissor: 'Ministério do Desenvolvimento Agrário (MDA); em Mato Grosso, Empaer',
    linkDeReferencia: 'https://www.empaer.mt.gov.br/caf-cadastro-da-agricultura-familiar',
    regras: [],
  },
  {
    id: 'comprovante-terra',
    nome: 'Comprovante da terra',
    nomeSimples: 'um papel da terra (escritura, contrato ou declaração de posse)',
    descricao: 'Um comprovante de propriedade ou de posse do imóvel rural.',
    camada: 3,
    orgaoEmissor: 'INCRA ou cartório de registro de imóveis',
    linkDeReferencia: 'https://www.gov.br/incra/pt-br',
    regras: [],
  },
  {
    id: 'car',
    nome: 'CAR',
    nomeSimples: 'o CAR (cadastro ambiental da propriedade)',
    descricao: 'Cadastro Ambiental Rural do imóvel, sem pendências.',
    camada: 4,
    orgaoEmissor: 'Sicar (Serviço Florestal Brasileiro)',
    linkDeReferencia: 'https://www.car.gov.br/',
    regras: [],
  },
  {
    id: 'consulta-embargo',
    nome: 'Consulta de embargo (Ibama)',
    nomeSimples: 'a consulta de embargo, que o técnico faz para você',
    descricao: 'Consulta pública de áreas embargadas, feita pelo técnico.',
    camada: 4,
    orgaoEmissor: 'Ibama',
    linkDeReferencia:
      'https://servicos.ibama.gov.br/ctf/publico/areasembargadas/ConsultaPublicaAreasEmbargadas.php',
    regras: [],
  },
];

export function catalogoInicialDeMT(agora: Date): {
  requisitos: Requisito[];
  modelo: ModeloDeChecklist;
} {
  const requisitos = REQUISITOS_INICIAIS.map((r) =>
    Requisito.criar({ ...r, revisadoPor: REVISADO_POR, agora }),
  );
  const modelo = ModeloDeChecklist.criar({
    id: ID_DO_MODELO_INICIAL_DE_MT,
    nome: 'Documentos básicos do crédito rural — MT',
    descricao: 'Modelo inicial: os documentos das camadas 1 a 4 do MVP.',
    uf: 'MT',
    requisitoIds: requisitos.map((r) => r.id),
    revisadoPor: REVISADO_POR,
    agora,
  });
  return { requisitos, modelo };
}
