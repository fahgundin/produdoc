import type {
  CampoAlteravelDaAcaoDto,
  DependenciaDaAcaoDto,
  EstadoDaAcaoDto,
  EtapaDto,
  IndicadorDeValidacaoDto,
  ItemDeValidacaoDto,
  NomeDoCampoDto,
  SituacaoDeDocumentoDto,
  TipoDeDocumentoDto,
} from '@produdoc/contratos';

export const ROTULO_DOCUMENTO: Record<TipoDeDocumentoDto, string> = {
  cpf: 'CPF',
  identidade: 'RG / CNH',
  'comprovante-residencia': 'Comprovante de residência',
  caf: 'CAF',
  'comprovante-terra': 'Comprovante da terra',
  car: 'CAR',
  'consulta-embargo': 'Consulta de embargo (Ibama)',
};

export const ROTULO_SITUACAO: Record<SituacaoDeDocumentoDto, string> = {
  pendente: 'Pendente',
  enviado: 'Enviado, a conferir',
  conferido: 'Conferido',
  irregular: 'Irregular',
};

export const ROTULO_ETAPA: Record<EtapaDto, string> = {
  'em-coleta': 'Em coleta',
  'em-validacao': 'Em validação',
  'novo-lead': 'Novo lead',
  'aguardando-agricultor': 'Aguardando o agricultor',
  'em-conferencia': 'Em conferência',
  'pronto-para-proposta': 'Pronto para proposta',
  encerrado: 'Encerrado',
};

export const ROTULO_CAMPO: Record<NomeDoCampoDto, string> = {
  linhaDeCredito: 'Linha de crédito',
  comunidade: 'Comunidade',
  areaHectares: 'Área (ha)',
  tipoDePosse: 'Tipo de posse',
  atividades: 'Atividades',
  rendaAnualEstimada: 'Renda anual estimada',
  objetivo: 'O que quer fazer',
  membros: 'Membros da família',
};

export const ROTULO_INDICADOR: Record<IndicadorDeValidacaoDto, string> = {
  pronto: 'Pronto',
  'precisa-de-atencao': 'Precisa de atenção',
};

export const ROTULO_SITUACAO_DO_ITEM: Record<ItemDeValidacaoDto['situacao'], string> = {
  ok: 'ok',
  faltando: 'faltando',
  inconsistente: 'não confere',
  'perguntar-ao-agricultor': 'perguntar à família',
};

export const ROTULO_ASSUNTO: Record<ItemDeValidacaoDto['assunto'], string> = {
  ...ROTULO_CAMPO,
  municipio: 'Município',
  cpf: 'CPF',
  documentos: 'Documentos',
  geral: 'Geral',
};

export const ROTULO_ESTADO_DA_ACAO: Record<EstadoDaAcaoDto, string> = {
  'a-iniciar': 'A iniciar',
  'em-andamento': 'Em andamento',
  'aguardando-orgao': 'Aguardando órgão',
  concluida: 'Concluída',
};

export const ROTULO_DEPENDENCIA: Record<DependenciaDaAcaoDto, string> = {
  instituicao: 'Instituição',
  familia: 'Família',
  orgao: 'Órgão',
  terceiro: 'Terceiro',
};

export const ROTULO_CAMPO_DA_ACAO: Record<CampoAlteravelDaAcaoDto, string> = {
  descricao: 'Descrição',
  responsavelId: 'Responsável',
  proximoPasso: 'Próximo passo',
  dependeDe: 'De quem depende',
  acompanharEm: 'Acompanhar em',
  orgao: 'Órgão',
  protocolo: 'Protocolo',
  dataDoProtocolo: 'Data do protocolo',
};

/** Data de calendário (AAAA-MM-DD) em DD/MM/AAAA, sem passar por fuso horário. */
export const dataCurta = (data: string) => data.split('-').reverse().join('/');

/** Camadas de documentos do MVP (PROJETO.md). */
export const ROTULO_CAMADA: Record<number, string> = {
  1: 'Pessoais',
  2: 'Enquadramento',
  3: 'Terra',
  4: 'Ambiental',
};
