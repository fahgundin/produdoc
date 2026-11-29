import {
  AUTOR_AGRICULTOR,
  AUTOR_SISTEMA,
  ETAPA_INICIAL,
  TRANSICOES,
  type Atribuicao,
  type Autor,
  type Etapa,
  type EventoDaFicha,
  type FormatoDaMensagem,
  type OrigemDaFicha,
} from './acompanhamento';
import {
  aplicarAlteracao,
  novaAcao,
  resumirAndamento,
  transitarAcao,
  type AcaoDeRegularizacao,
  type AlteracaoDeAcao,
  type AndamentoDasAcoes,
  type EntradaDeAcao,
  type EstadoDaAcao,
} from './acao-de-regularizacao';
import {
  aplicarAlteracaoDeImpedimento,
  novoImpedimento,
  resumirImpedimentos,
  transitarImpedimento,
  type AlteracaoDeImpedimento,
  type EntradaDeImpedimento,
  type EstadoDoImpedimento,
  type Impedimento,
  type OrigemDoImpedimento,
  type ResumoDeImpedimentos,
} from './impedimento';
import {
  copiarAvaliacaoAmbiental,
  mesmoImovel,
  novaAvaliacaoAmbiental,
  novoRegistroDeVerificacao,
  resumirAvaliacaoAmbiental,
  type AvaliacaoAmbiental,
  type EntradaDeAvaliacaoAmbiental,
  type EntradaDeVerificacaoAmbiental,
  type RegistroDeVerificacaoAmbiental,
  type ResumoDaAvaliacaoAmbiental,
} from './avaliacao-ambiental';
import { Cpf } from '../compartilhado/cpf';
import { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { Telefone } from '../compartilhado/telefone';
import {
  DadosCadastrais,
  type EntradaDoCampo,
  type FotoDosDadosCadastrais,
  type NomeDoCampo,
  type OpcoesDoRegistro,
  type OrigemDoDado,
  type QuemConfirma,
} from './dados-cadastrais';
import type { RelatorioDeValidacao } from './validacao';
import {
  ChecklistDaFicha,
  type AlteracaoDeItem,
  type EntradaDeItemAvulso,
  type FotoDoChecklist,
  type ItemDoChecklist,
  type LeituraDoChecklist,
} from '../checklist/checklist-da-ficha';
import type { ModeloDeChecklist } from '../checklist/modelo-de-checklist';
import type { PerfilDaFicha } from '../checklist/regra-de-aplicabilidade';
import type { Requisito } from '../checklist/requisito';
import { TIPOS_DE_DOCUMENTO, type Documento, type SituacaoDeDocumento } from './documento';
import { catalogoInicialDeMT } from '../checklist/catalogo-inicial';
import { municipioDeMT } from './municipios-de-mt';
import type { Destino, MotivoDaAtribuicao } from '../roteamento/roteamento';

export type { OrigemDaFicha };

/** O que a família pode pedir sobre o CAF e o CAR. */
export type Servico = 'consultar-caf' | 'fazer-caf' | 'consultar-car' | 'fazer-car';

export interface PedidoDeServico {
  servico: Servico;
  /** Ainda falta saber quem é a pessoa: o técnico não foi chamado. */
  aguardandoIdentificacao: boolean;
  tentativas: number;
}

/** Os dados iniciais; resolvidos, o bot pergunta o que a família quer fazer. */
const ITENS_INICIAIS = ['cpf', 'identidade', 'comprovante-residencia'];
/** O que se pergunta à família pelo WhatsApp, nesta ordem (#12). */
export const CAMPOS_DA_COLETA = [
  'areaHectares',
  'tipoDePosse',
  'atividades',
  'comunidade',
  'objetivo',
] as const satisfies readonly NomeDoCampo[];
export type CampoDaColeta = (typeof CAMPOS_DA_COLETA)[number];
/** Resposta que não se entende: a pergunta se repete uma vez e depois é pulada. */
const TENTATIVAS_POR_PERGUNTA = 2;

/** Sem mensagem do técnico por este tempo, o bot volta a atender (#124). */
export const HORAS_DE_PAUSA_DO_BOT = 24;

/** Quantas mensagens se guardam, no máximo, antes da resposta ao consentimento. */
const MAXIMO_DE_RELATOS_RETIDOS = 3;

/**
 * Mensagem recebida antes da resposta ao consentimento (#120): não é lida, não vai à linha do tempo
 * nem à API. Do áudio guarda-se só a referência da mensagem.
 */
export interface RelatoRetido {
  tipo: 'texto' | 'audio';
  /** O texto escrito, ou a referência do áudio. */
  conteudo: string;
  em: Date;
}

/** Antes da validação a ficha ainda não é lead (#26). */
const ETAPAS_ANTES_DO_LEAD: readonly Etapa[] = ['em-coleta', 'em-validacao'];

/** A família consentiu e há uma história contada por ela (#125). */
export interface HistoriaRecebida {
  /** Verdadeiro enquanto a história é transcrita e lida. */
  interpretando: boolean;
}

export interface EstadoDaColeta {
  puladas: CampoDaColeta[];
  /** Respostas não entendidas à pergunta atual. */
  falha?: { campo: CampoDaColeta; vezes: number };
}

/** Resposta do agricultor ao pedido de consentimento (LGPD, #9). */
export interface Consentimento {
  aceito: boolean;
  em: Date;
  versao: string;
  canal: 'whatsapp';
}

/**
 * Localização mandada pelo WhatsApp (#27). Dado pessoal: fica só na ficha, nunca na fila nem na API.
 */
export interface LocalizacaoDaFicha {
  latitude: number;
  longitude: number;
  em: Date;
}

/** Código do QR de convite de uma instituição que chegou pelo WhatsApp (#27). */
export interface ConviteRecebido {
  codigo: string;
  em: Date;
}

/** De onde veio o município de uma ficha do WhatsApp. */
export type OrigemDoMunicipio = 'texto' | 'audio' | 'localizacao';

/** Limite do WhatsApp para uma mensagem de texto. */
export const TAMANHO_MAXIMO_DA_MENSAGEM = 4096;

export interface DadosNovaFicha {
  id: string;
  nomeResponsavel: string;
  telefone: string;
  cpf?: string;
  municipio: string;
  uf: string;
  origem: OrigemDaFicha;
  agora: Date;
}

export interface FotoDaFicha {
  id: string;
  nomeResponsavel: string;
  telefone: string;
  cpf?: string;
  municipio: string;
  uf: string;
  origem: OrigemDaFicha;
  checklist: FotoDoChecklist;
  documentos: Documento[];
  dadosCadastrais: FotoDosDadosCadastrais;
  etapa: Etapa;
  instituicaoId?: string;
  intermediarioId?: string;
  eventos: EventoDaFicha[];
  consentimentoPedidoEm?: Date;
  consentimento?: Consentimento;
  arquivosSemTipo?: string[];
  /** A própria família disse o nome (ficha do WhatsApp). */
  nomeInformado?: boolean;
  /** A família respondeu SIM ao nome e CPF. */
  identificacaoConfirmada?: boolean;
  pedidoDeServico?: PedidoDeServico;
  opcoesDosArquivos?: string[];
  /** Campos devolvidos ao agricultor que esperam o SIM ou NÃO dele (#13). */
  devolutivaPendente?: NomeDoCampo[];
  coleta?: EstadoDaColeta;
  relatosRetidos?: RelatoRetido[];
  historia?: HistoriaRecebida;
  botDevolvidoEm?: Date;
  /** Ações de regularização das pendências (#57). Ausente em fotos antigas e em fichas sem ações. */
  acoes?: AcaoDeRegularizacao[];
  /** Impedimentos além da documentação (#76). Ausente em fotos antigas e em fichas sem impedimentos. */
  impedimentos?: Impedimento[];
  /** Avaliações ambientais por imóvel (#85). Ausente em fotos antigas e em fichas sem avaliação. */
  avaliacoesAmbientais?: AvaliacaoAmbiental[];
  /** Laudo do validador (#26). Ausente em fotos antigas e em fichas que ainda não foram validadas. */
  validacao?: RelatorioDeValidacao;
  /** O município veio do agricultor (fala ou localização), sem conferência de uma pessoa (#27). */
  origemDoMunicipio?: OrigemDoMunicipio;
  localizacao?: LocalizacaoDaFicha;
  convite?: ConviteRecebido;
  /** Instituições entre as quais o agricultor foi perguntado (menção ambígua, #27). */
  escolhaDeInstituicao?: string[];
  criadaEm: Date;
  atualizadaEm: Date;
}

/**
 * Ficha da família agricultora: o registro único alimentado pelo WhatsApp (agricultor)
 * e pelo painel (intermediário). É o agregado raiz do domínio.
 */
export type SituacaoDoChecklist = 'com-a-familia' | 'aguardando-conferencia' | 'concluido';

export class FichaFamilia {
  private _opcoesDosArquivos: string[] | undefined;
  private _botDevolvidoEm: Date | undefined;
  private _acoes: AcaoDeRegularizacao[] = [];
  private _impedimentos: Impedimento[] = [];
  private _avaliacoesAmbientais: AvaliacaoAmbiental[] = [];
  private _origemDoMunicipio: OrigemDoMunicipio | undefined;
  private _localizacao: LocalizacaoDaFicha | undefined;
  private _convite: ConviteRecebido | undefined;
  private _escolhaDeInstituicao: string[] = [];

  private constructor(
    readonly id: string,
    private _nomeResponsavel: string,
    readonly telefone: Telefone,
    private _cpf: Cpf | undefined,
    private _municipio: string,
    readonly uf: string,
    readonly origem: OrigemDaFicha,
    private readonly _checklist: ChecklistDaFicha,
    /** Dados da família e da propriedade, cada um com origem e confirmação. */
    readonly dados: DadosCadastrais,
    readonly criadaEm: Date,
    private _atualizadaEm: Date,
    private _etapa: Etapa,
    private _atribuicao: Atribuicao | undefined,
    private readonly _eventos: EventoDaFicha[],
    private _consentimentoPedidoEm?: Date,
    private _consentimento?: Consentimento,
    private _arquivosSemTipo: string[] = [],
    private _validacao: RelatorioDeValidacao | undefined = undefined,
    private _nomeInformado = false,
    private _identificacaoConfirmada = false,
    private _devolutivaPendente: NomeDoCampo[] = [],
    private _pedidoDeServico: PedidoDeServico | undefined = undefined,
    private _coleta: EstadoDaColeta = { puladas: [] },
    private _relatosRetidos: RelatoRetido[] = [],
    private _historia: HistoriaRecebida | undefined = undefined,
  ) {}

  static criar(dados: DadosNovaFicha): FichaFamilia {
    const nome = dados.nomeResponsavel.trim();
    if (nome.length < 2) {
      throw new ErroDeDominio('NOME_INVALIDO', 'Nome do responsável é obrigatório');
    }
    const uf = dados.uf.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(uf)) {
      throw new ErroDeDominio('UF_INVALIDA', 'UF deve ter duas letras');
    }
    return new FichaFamilia(
      dados.id,
      nome,
      Telefone.criar(dados.telefone),
      dados.cpf ? Cpf.criar(dados.cpf) : undefined,
      dados.municipio.trim(),
      uf,
      dados.origem,
      ChecklistDaFicha.vazio(),
      DadosCadastrais.vazio(),
      dados.agora,
      dados.agora,
      ETAPA_INICIAL[dados.origem],
      undefined,
      [{ tipo: 'ficha-criada', em: dados.agora, autor: AUTOR_SISTEMA, origem: dados.origem }],
    );
  }

  /** Reconstrói a partir da persistência. Não revalida regras de criação. */
  private static restaurarChecklist(
    foto: Omit<FotoDaFicha, 'checklist' | 'documentos'> &
      Partial<Pick<FotoDaFicha, 'checklist' | 'documentos'>>,
  ): ChecklistDaFicha {
    if (foto.checklist) return ChecklistDaFicha.restaurar(foto.checklist);
    const checklist = ChecklistDaFicha.vazio();
    if (!foto.documentos?.length) return checklist;
    const { modelo, requisitos } = catalogoInicialDeMT(foto.criadaEm);
    const inicial = ChecklistDaFicha.vazio();
    inicial.aplicarModelo(
      modelo,
      requisitos,
      { uf: 'MT', municipio: foto.municipio, atividades: [] },
      foto.criadaEm,
      AUTOR_SISTEMA,
    );
    const base = inicial.foto();
    return ChecklistDaFicha.restaurar({
      ...base,
      historico: [],
      itens: base.itens.map((item) => {
        const documento = foto.documentos?.find((d) => d.tipo === item.id);
        if (!documento) return item;
        const dados = FichaFamilia.comAnexosEmLista(documento);
        return {
          ...item,
          situacao: dados.situacao,
          atualizadoEm: dados.atualizadoEm,
          ...(dados.observacao ? { observacao: dados.observacao } : {}),
          ...(dados.anexos ? { anexos: dados.anexos } : {}),
        };
      }),
    });
  }

  static restaurar(
    foto: Omit<FotoDaFicha, 'checklist' | 'documentos'> &
      Partial<Pick<FotoDaFicha, 'checklist' | 'documentos'>>,
  ): FichaFamilia {
    const ficha = new FichaFamilia(
      foto.id,
      foto.nomeResponsavel,
      Telefone.criar(foto.telefone),
      foto.cpf ? Cpf.criar(foto.cpf) : undefined,
      foto.municipio,
      foto.uf,
      foto.origem,
      FichaFamilia.restaurarChecklist(foto),
      DadosCadastrais.restaurar(foto.dadosCadastrais ?? {}),
      foto.criadaEm,
      foto.atualizadaEm,
      foto.etapa ?? ETAPA_INICIAL[foto.origem],
      foto.instituicaoId
        ? {
            instituicaoId: foto.instituicaoId,
            ...(foto.intermediarioId ? { intermediarioId: foto.intermediarioId } : {}),
          }
        : undefined,
      [...(foto.eventos ?? [])],
      foto.consentimentoPedidoEm,
      foto.consentimento,
      [
        ...(foto.arquivosSemTipo ?? []),
        // Formato anterior à #80: um arquivo só.
        ...((foto as { arquivoSemTipo?: string }).arquivoSemTipo
          ? [(foto as { arquivoSemTipo?: string }).arquivoSemTipo!]
          : []),
      ],
      foto.validacao
        ? { ...foto.validacao, itens: foto.validacao.itens.map((i) => ({ ...i })) }
        : undefined,
      foto.nomeInformado ?? false,
      foto.identificacaoConfirmada ?? false,
      [...(foto.devolutivaPendente ?? [])],
      foto.pedidoDeServico ? { ...foto.pedidoDeServico } : undefined,
      foto.coleta ? { ...foto.coleta, puladas: [...foto.coleta.puladas] } : { puladas: [] },
      [...(foto.relatosRetidos ?? [])],
      foto.historia ? { ...foto.historia } : undefined,
    );
    ficha._botDevolvidoEm = foto.botDevolvidoEm;
    ficha._acoes = (foto.acoes ?? []).map(FichaFamilia.copiarAcao);
    ficha._impedimentos = (foto.impedimentos ?? []).map(FichaFamilia.copiarImpedimento);
    ficha._avaliacoesAmbientais = (foto.avaliacoesAmbientais ?? []).map(copiarAvaliacaoAmbiental);
    ficha._opcoesDosArquivos = foto.opcoesDosArquivos ? [...foto.opcoesDosArquivos] : undefined;
    ficha._origemDoMunicipio = foto.origemDoMunicipio;
    ficha._localizacao = foto.localizacao ? { ...foto.localizacao } : undefined;
    ficha._convite = foto.convite ? { ...foto.convite } : undefined;
    ficha._escolhaDeInstituicao = [...(foto.escolhaDeInstituicao ?? [])];
    return ficha;
  }

  get nomeResponsavel(): string {
    return this._nomeResponsavel;
  }

  get municipio(): string {
    return this._municipio;
  }

  get origemDoMunicipio(): OrigemDoMunicipio | undefined {
    return this._origemDoMunicipio;
  }

  get localizacao(): LocalizacaoDaFicha | undefined {
    return this._localizacao ? { ...this._localizacao } : undefined;
  }

  get convite(): ConviteRecebido | undefined {
    return this._convite ? { ...this._convite } : undefined;
  }

  /** Instituições oferecidas ao agricultor, na ordem da pergunta; vazio quando não há pergunta. */
  get escolhaDeInstituicao(): readonly string[] {
    return this._escolhaDeInstituicao;
  }

  /**
   * O agricultor disse (ou mandou pela localização) o município onde mora (#27). Só na ficha do
   * WhatsApp e só enquanto ela não tem município: o primeiro que chega vale, e o do painel nunca é
   * trocado. Guarda o nome oficial; fora de MT é recusado. Devolve se mudou.
   */
  informarMunicipio(municipio: string, origem: OrigemDoMunicipio, agora: Date): boolean {
    const oficial = municipioDeMT(municipio);
    if (!oficial) {
      throw new ErroDeDominio('MUNICIPIO_INVALIDO', 'Município fora de Mato Grosso');
    }
    if (this.origem !== 'whatsapp' || this._municipio.trim()) return false;
    this._municipio = oficial;
    this._origemDoMunicipio = origem;
    this._atualizadaEm = agora;
    return true;
  }

  /** Guarda a localização exata mandada pelo WhatsApp; a última recebida vale. */
  registrarLocalizacao(latitude: number, longitude: number, agora: Date): void {
    const valida =
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180;
    if (!valida) throw new ErroDeDominio('LOCALIZACAO_INVALIDA', 'Localização inválida');
    this._localizacao = { latitude, longitude, em: agora };
    this._atualizadaEm = agora;
  }

  /** Guarda o código do QR de convite. Depois de a ficha ter uma instituição, não muda mais nada. */
  registrarConvite(codigo: string, agora: Date): boolean {
    if (this._atribuicao || this._convite?.codigo === codigo) return false;
    this._convite = { codigo, em: agora };
    this._atualizadaEm = agora;
    return true;
  }

  /** Menção ambígua (#27): guarda as opções da pergunta, na ordem em que foram mostradas. */
  perguntarInstituicao(instituicoes: readonly string[], agora: Date): void {
    this.exigirLead();
    if (instituicoes.length < 2) {
      throw new ErroDeDominio('ESCOLHA_INVALIDA', 'A pergunta precisa de duas opções ou mais');
    }
    this._escolhaDeInstituicao = [...instituicoes];
    this._atualizadaEm = agora;
  }

  /**
   * Atribuição automática do lead (#27): convite, citação ou município. Só no lead ainda sem
   * instituição; o motivo vai para a linha do tempo e a pergunta pendente, se havia, se encerra.
   */
  rotear(
    destino: Destino,
    motivo: Exclude<MotivoDaAtribuicao, 'reencaminhado'>,
    agora: Date,
    observacao?: string,
  ): void {
    this.exigirLead();
    if (this._atribuicao) {
      throw new ErroDeDominio('LEAD_JA_ATRIBUIDO', 'Este lead já tem uma instituição');
    }
    this._escolhaDeInstituicao = [];
    this.atribuir(destino, AUTOR_SISTEMA, agora, observacao, motivo);
  }

  /**
   * O intermediário refaz a atribuição (#27): passa o lead a outra instituição, que o recebe sem
   * responsável. O motivo fica na linha do tempo.
   */
  reencaminharLead(instituicaoId: string, autor: Autor, agora: Date, observacao?: string): void {
    this.exigirLead();
    if (instituicaoId.trim() === this.instituicaoId) {
      throw new ErroDeDominio('MESMA_INSTITUICAO', 'O lead já está nesta instituição');
    }
    this._escolhaDeInstituicao = [];
    this.atribuir(
      { instituicaoId },
      autor,
      agora,
      observacao === undefined ? undefined : Cpf.mascararEmTexto(observacao),
      'reencaminhado',
    );
  }

  get cpf(): Cpf | undefined {
    return this._cpf;
  }

  get atualizadaEm(): Date {
    return this._atualizadaEm;
  }

  get etapa(): Etapa {
    return this._etapa;
  }

  get instituicaoId(): string | undefined {
    return this._atribuicao?.instituicaoId;
  }

  get intermediarioId(): string | undefined {
    return this._atribuicao?.intermediarioId;
  }

  get eventos(): readonly EventoDaFicha[] {
    return this._eventos;
  }

  get consentimentoPedidoEm(): Date | undefined {
    return this._consentimentoPedidoEm;
  }

  get consentimento(): Consentimento | undefined {
    return this._consentimento;
  }

  get relatosRetidos(): readonly RelatoRetido[] {
    return this._relatosRetidos;
  }

  /** Só enquanto a pergunta do consentimento não foi respondida; depois disso não faz nada. */
  reterRelato(relato: Omit<RelatoRetido, 'em'>, agora: Date): void {
    if (this._consentimento) return;
    if (this._relatosRetidos.length >= MAXIMO_DE_RELATOS_RETIDOS) return;
    if (this._relatosRetidos.some((r) => r.conteudo === relato.conteudo)) return;
    this._relatosRetidos = [...this._relatosRetidos, { ...relato, em: agora }];
    this._atualizadaEm = agora;
  }

  descartarRelatosRetidos(agora: Date): void {
    this._relatosRetidos = [];
    this._atualizadaEm = agora;
  }

  /** Apaga o que passou do prazo; `true` se apagou algo. */
  apagarRelatosAnterioresA(limite: Date, agora: Date): boolean {
    const ficam = this._relatosRetidos.filter((r) => r.em >= limite);
    if (ficam.length === this._relatosRetidos.length) return false;
    this._relatosRetidos = ficam;
    this._atualizadaEm = agora;
    return true;
  }

  get antesDeSerLead(): boolean {
    return ETAPAS_ANTES_DO_LEAD.includes(this._etapa);
  }

  /** Há uma história a ler. Só vale com aceite e antes de a ficha virar lead (#125). */
  receberHistoria(agora: Date): void {
    if (!this.consentiu || !this.antesDeSerLead) return;
    this._historia = { interpretando: true };
    this._atualizadaEm = agora;
  }

  /** A leitura terminou, com ou sem sucesso; `true` se havia leitura em andamento. */
  concluirInterpretacao(agora: Date): boolean {
    if (!this._historia?.interpretando) return false;
    this._historia = { interpretando: false };
    this._atualizadaEm = agora;
    return true;
  }

  /** Alguma vez houve história a ler: a ficha continua visível depois disso. */
  get contouHistoria(): boolean {
    return !!this._historia;
  }

  get interpretandoHistoria(): boolean {
    return this.consentiu && !!this._historia?.interpretando;
  }

  /** Contou a história, ainda não é lead e nenhuma pessoa respondeu. */
  get possivelLead(): boolean {
    return (
      this.consentiu &&
      !!this._historia &&
      this.antesDeSerLead &&
      !this._eventos.some((e) => e.tipo === 'mensagem-enviada' && !e.automatica)
    );
  }

  /** Sem aceite, o sistema não abre mensagem nem extrai dados da família (ver `reterRelato`). */
  get consentiu(): boolean {
    return this._consentimento?.aceito === true;
  }

  marcarConsentimentoPedido(agora: Date): void {
    this._consentimentoPedidoEm = agora;
    this._atualizadaEm = agora;
  }

  registrarConsentimento(consentimento: Consentimento): void {
    this._consentimento = { ...consentimento };
    if (!consentimento.aceito) this._relatosRetidos = [];
    this._atualizadaEm = consentimento.em;
  }

  /** Revoga o aceite e deixa o pedido na linha do tempo, para o intermediário apagar os dados. */
  pedirExclusaoDosDados(agora: Date): void {
    this._relatosRetidos = [];
    if (this._consentimento) {
      this._consentimento = { ...this._consentimento, aceito: false, em: agora };
    }
    this._eventos.push({ tipo: 'exclusao-de-dados-pedida', em: agora, autor: 'agricultor' });
    this._atualizadaEm = agora;
  }

  /** O nome do perfil só é guardado depois do aceite. */
  identificar(nome: string): void {
    if (nome.trim().length >= 2) this._nomeResponsavel = nome.trim();
  }

  /** No WhatsApp, o nome do perfil é provisório até a família dizer o nome completo. */
  get precisaInformarNome(): boolean {
    return this.origem === 'whatsapp' && !this._nomeInformado;
  }

  informarNome(nome: string, agora: Date): void {
    if (nome.trim().length < 2) {
      throw new ErroDeDominio('NOME_INVALIDO', 'Nome do responsável é obrigatório');
    }
    this._nomeResponsavel = nome.trim();
    this._nomeInformado = true;
    this._atualizadaEm = agora;
  }

  /** Nome e CPF ditos pela família, ainda sem o SIM dela. */
  get precisaConfirmarIdentificacao(): boolean {
    return (
      this._nomeInformado &&
      !this._identificacaoConfirmada &&
      !!this._cpf &&
      this._checklist.item('cpf')?.situacao === 'enviado'
    );
  }

  /** NÃO descarta o nome e o CPF informados, para a família dizer de novo. */
  responderIdentificacao(correta: boolean, agora: Date): void {
    if (correta) {
      this._identificacaoConfirmada = true;
    } else {
      this._nomeInformado = false;
      this._cpf = undefined;
      if (this._checklist.item('cpf')) {
        this.atualizarDocumento('cpf', 'pendente', agora, undefined, AUTOR_AGRICULTOR);
      }
    }
    this._atualizadaEm = agora;
  }

  /** Já se sabe quem é: confirmado pela família, conferido por uma pessoa ou criado no painel. */
  get identificada(): boolean {
    return (
      this.origem !== 'whatsapp' ||
      this._identificacaoConfirmada ||
      this._checklist.item('cpf')?.situacao === 'conferido'
    );
  }

  get pedidoDeServico(): PedidoDeServico | undefined {
    return this._pedidoDeServico;
  }

  /** Anota o pedido. Sem identificação, fica esperando o nome e o CPF. */
  pedirServico(servico: Servico, aguardandoIdentificacao: boolean, agora: Date): void {
    const tentativas = this._pedidoDeServico?.tentativas ?? 0;
    this._pedidoDeServico = { servico, aguardandoIdentificacao, tentativas };
    this._atualizadaEm = agora;
  }

  /** Mais uma tentativa de se identificar sem sucesso; devolve quantas já foram. */
  contarTentativaDeIdentificacao(agora: Date): number {
    if (!this._pedidoDeServico?.aguardandoIdentificacao) return 0;
    this._pedidoDeServico.tentativas += 1;
    this._atualizadaEm = agora;
    return this._pedidoDeServico.tentativas;
  }

  /** Só para quem se identificou pelo bot, já mandou os dados iniciais e ainda não pediu nada. */
  get aguardandoEscolhaDoServico(): boolean {
    const passo = this.proximoPasso()?.id;
    return (
      this._identificacaoConfirmada &&
      !this.campoAPerguntar &&
      !this._pedidoDeServico &&
      !!passo &&
      !ITENS_INICIAIS.includes(passo)
    );
  }

  /**
   * Próxima pergunta sobre a família (#12): o primeiro campo que ela ainda não contou nem pulou.
   * Só depois do nome e CPF confirmados; um documento com problema passa na frente.
   */
  get campoAPerguntar(): CampoDaColeta | undefined {
    if (this.origem !== 'whatsapp' || !this._identificacaoConfirmada) return undefined;
    if (this.proximoPasso()?.situacao === 'irregular') return undefined;
    return CAMPOS_DA_COLETA.find(
      (c) => this.dados.emAberto(c) && !this._coleta.puladas.includes(c),
    );
  }

  /** Perguntados que a família não soube ou não conseguiu responder: ficam para o intermediário. */
  get camposSemResposta(): CampoDaColeta[] {
    return this._coleta.puladas.filter((c) => this.dados.emAberto(c));
  }

  /** Dados da coleta que a família contou e ainda não confirmou. */
  get respostasAConfirmar(): CampoDaColeta[] {
    return CAMPOS_DA_COLETA.filter(
      (c) => this.dados.campo(c)?.confirmacao === 'rascunho' && !this.dados.emAberto(c),
    );
  }

  /** "Não sei". */
  pularPergunta(campo: CampoDaColeta, agora: Date): void {
    const puladas = this._coleta.puladas.filter((c) => c !== campo);
    this._coleta = { puladas: [...puladas, campo] };
    this._atualizadaEm = agora;
  }

  contarRespostaNaoEntendida(campo: CampoDaColeta, agora: Date): void {
    const vezes = this._coleta.falha?.campo === campo ? this._coleta.falha.vezes + 1 : 1;
    if (vezes >= TENTATIVAS_POR_PERGUNTA) return this.pularPergunta(campo, agora);
    this._coleta = { puladas: this._coleta.puladas, falha: { campo, vezes } };
    this._atualizadaEm = agora;
  }

  /** Relatório do validador anexado à ficha, se já foi validada. */
  get validacao(): RelatorioDeValidacao | undefined {
    return this._validacao;
  }

  /** Checklist próprio desta ficha (cópia independente do catálogo). Só leitura: mude pelos métodos abaixo. */
  get checklist(): LeituraDoChecklist {
    return this._checklist;
  }

  /**
   * O que se sabe da ficha para decidir quais exigências valem para ela. Só entra dado confirmado por
   * uma pessoa: rascunho de áudio ou texto não monta checklist (PROJETO.md, princípio 5).
   */
  perfil(): PerfilDaFicha {
    const valor = <C extends NomeDoCampo>(c: C) => {
      const campo = this.dados.campo(c);
      return campo?.confirmacao === 'rascunho' ? undefined : campo?.valor;
    };
    const tipoDePosse = valor('tipoDePosse');
    const areaHectares = valor('areaHectares');
    const linhaDeCredito = valor('linhaDeCredito');
    return {
      uf: this.uf,
      // Município dito pelo agricultor é rascunho: não escolhe exigências (#27).
      municipio: this._origemDoMunicipio ? '' : this._municipio,
      atividades: valor('atividades') ?? [],
      ...(tipoDePosse ? { tipoDePosse } : {}),
      ...(areaHectares !== undefined ? { areaHectares } : {}),
      ...(linhaDeCredito ? { linhaDeCredito } : {}),
    };
  }

  /**
   * Monta (ou completa) o checklist a partir do modelo e das regras de aplicabilidade sobre o perfil.
   * Só inclui requisitos ativos que faltam; nunca remove nem reabre item. Devolve os ids incluídos.
   */
  montarChecklist(
    modelo: ModeloDeChecklist,
    requisitos: readonly Requisito[],
    agora: Date,
    autor: Autor = 'sistema',
  ): string[] {
    const incluidos = this._checklist.aplicarModelo(
      modelo,
      requisitos,
      this.perfil(),
      agora,
      autor,
    );
    this._atualizadaEm = agora;
    return incluidos;
  }

  acrescentarRequisito(requisito: Requisito, agora: Date, autor: Autor): ItemDoChecklist {
    const item = this._checklist.acrescentarDoCatalogo(requisito, agora, autor);
    this._atualizadaEm = agora;
    return item;
  }

  acrescentarItemAvulso(entrada: EntradaDeItemAvulso, agora: Date, autor: Autor): ItemDoChecklist {
    const item = this._checklist.acrescentarAvulso(entrada, agora, autor);
    this._atualizadaEm = agora;
    return item;
  }

  dispensarItem(id: string, motivo: string, agora: Date, autor: Autor): void {
    this._checklist.dispensar(id, motivo, agora, autor);
    this._atualizadaEm = agora;
  }

  reativarItem(id: string, agora: Date, autor: Autor): void {
    this._checklist.reativar(id, agora, autor);
    this._atualizadaEm = agora;
  }

  alterarItem(id: string, mudancas: AlteracaoDeItem, agora: Date, autor: Autor): void {
    this._checklist.alterar(id, mudancas, agora, autor);
    this._atualizadaEm = agora;
  }

  /** Muda a situação de um item do checklist (documento). Irregular exige observação. */
  atualizarDocumento(
    itemId: string,
    situacao: SituacaoDeDocumento,
    agora: Date,
    observacao?: string,
    autor: Autor = 'sistema',
  ): void {
    const antes = this._checklist.item(itemId);
    this._checklist.atualizarSituacao(itemId, situacao, agora, observacao, autor);
    const tipo = TIPOS_DE_DOCUMENTO.find((t) => t === itemId);
    const obs = observacao?.trim();
    if (tipo && antes && (antes.situacao !== situacao || antes.observacao !== obs)) {
      this._eventos.push({
        tipo: 'documento-alterado',
        em: agora,
        autor: FichaFamilia.autorValido(autor),
        documento: tipo,
        de: antes.situacao,
        para: situacao,
        ...(obs ? { observacao: obs } : {}),
      });
    }
    this._atualizadaEm = agora;
  }

  get documentos(): Documento[] {
    return TIPOS_DE_DOCUMENTO.flatMap((tipo) => {
      const item = this._checklist.item(tipo);
      return item ? [{ ...item, tipo }] : [];
    });
  }

  informarCpf(cpf: Cpf, agora: Date): boolean {
    const item = this._checklist.item('cpf');
    if (this._cpf && this._cpf.valor !== cpf.valor && item?.situacao !== 'irregular') return false;
    this._cpf = cpf;
    if (item && !item.dispensa && item.situacao !== 'conferido') {
      this.atualizarDocumento('cpf', 'enviado', agora, undefined, AUTOR_AGRICULTOR);
    }
    this._atualizadaEm = agora;
    return true;
  }

  anexarDocumento(tipo: string, anexo: string, agora: Date): void {
    const item = this._checklist.item(tipo);
    if (!item || item.dispensa) {
      this.guardarArquivoSemTipo(anexo, agora);
      return;
    }
    if (item.situacao !== 'conferido') {
      this.atualizarDocumento(tipo, 'enviado', agora, undefined, AUTOR_AGRICULTOR);
    }
    this._checklist.anexar(tipo, anexo, agora);
    this._atualizadaEm = agora;
  }

  /** Arquivos que ainda não se sabe qual documento são; a família é perguntada. */
  get arquivosSemTipo(): readonly string[] {
    return this._arquivosSemTipo;
  }

  get opcoesDosArquivos(): readonly string[] | undefined {
    return this._opcoesDosArquivos;
  }

  registrarOpcoesDosArquivos(ids: readonly string[]): void {
    this._opcoesDosArquivos = [...ids];
  }

  guardarArquivoSemTipo(anexo: string, agora: Date): void {
    this._arquivosSemTipo = [...new Set([...this._arquivosSemTipo, anexo])];
    this._atualizadaEm = agora;
  }

  /** A família disse o que são os arquivos pendentes (frente e verso, por exemplo). */
  classificarArquivosSemTipo(tipo: string, agora: Date): void {
    if (!this._checklist.ativos.some((item) => item.id === tipo)) return;
    for (const anexo of this._arquivosSemTipo) this.anexarDocumento(tipo, anexo, agora);
    this._arquivosSemTipo = [];
    this._opcoesDosArquivos = undefined;
  }

  private static copiarAcao(acao: AcaoDeRegularizacao): AcaoDeRegularizacao {
    return { ...acao, ...(acao.conclusao ? { conclusao: { ...acao.conclusao } } : {}) };
  }

  private static copiarImpedimento(impedimento: Impedimento): Impedimento {
    return {
      ...impedimento,
      ...(impedimento.fechamento ? { fechamento: { ...impedimento.fechamento } } : {}),
    };
  }

  private static comAnexosEmLista(documento: Documento): Documento {
    const { anexo, ...resto } = documento as Documento & { anexo?: string };
    return anexo ? { ...resto, anexos: [anexo] } : resto;
  }

  /** Move a ficha no acompanhamento. Transições fora de `TRANSICOES` são recusadas. */
  mudarEtapa(para: Etapa, autor: Autor, agora: Date, observacao?: string): void {
    const quem = FichaFamilia.autorValido(autor);
    if (!TRANSICOES[this._etapa].includes(para)) {
      throw new ErroDeDominio(
        'TRANSICAO_INVALIDA',
        `Não é possível ir de ${this._etapa} para ${para}`,
      );
    }
    const obs = observacao?.trim();
    if (para === 'encerrado' && !obs) {
      throw new ErroDeDominio('MOTIVO_OBRIGATORIO', 'Informe o motivo do encerramento');
    }
    if (para === 'pronto-para-proposta' && !this._checklist.completo()) {
      throw new ErroDeDominio(
        'PENDENCIAS_ABERTAS',
        'Só fica pronta para proposta com checklist montado e todos os itens conferidos ou dispensados',
      );
    }
    this._eventos.push({
      tipo: 'etapa-alterada',
      em: agora,
      autor: quem,
      de: this._etapa,
      para,
      ...(obs ? { observacao: obs } : {}),
    });
    this._etapa = para;
    this._atualizadaEm = agora;
  }

  /** Quando a ficha entrou na caixa de leads. `undefined` fora da etapa `novo-lead`. */
  get leadDesde(): Date | undefined {
    if (this._etapa !== 'novo-lead') return undefined;
    const entrada = this._eventos.findLast(
      (e) => e.tipo === 'etapa-alterada' && e.para === 'novo-lead',
    );
    return entrada?.em ?? this.criadaEm;
  }

  /** Lead que espera um intermediário responsável há mais de `dias` dias corridos. */
  semResponsavelHaMaisDe(dias: number, agora: Date): boolean {
    const desde = this.leadDesde;
    if (!desde || this.intermediarioId) return false;
    return agora.getTime() - desde.getTime() > dias * 86_400_000;
  }

  /** Ações da caixa de leads só valem enquanto a ficha é um lead. */
  exigirLead(): void {
    if (this._etapa !== 'novo-lead') {
      throw new ErroDeDominio('LEAD_INDISPONIVEL', 'Este lead já saiu da caixa de leads');
    }
  }

  /** Quem assume o lead passa a responder por ele, e a ficha segue para conferência. */
  assumirLead(responsavel: Required<Atribuicao>, agora: Date): void {
    this.exigirLead();
    const { instituicaoId, intermediarioId } = responsavel;
    if (this.instituicaoId !== instituicaoId || this.intermediarioId !== intermediarioId) {
      this.atribuir(responsavel, intermediarioId, agora);
    }
    this.mudarEtapa('em-conferencia', intermediarioId, agora);
  }

  /** Tira o lead da caixa. O motivo é obrigatório e fica na linha do tempo. */
  descartarLead(motivo: string, autor: Autor, agora: Date): void {
    this.exigirLead();
    this.mudarEtapa('encerrado', autor, agora, Cpf.mascararEmTexto(motivo));
  }

  /**
   * Anexa o relatório do validador. Só durante `em-validacao`: o laudo vale para a coleta que acabou
   * de ser fechada, e o intermediário o recebe junto com o lead. Não muda nenhum dado da ficha.
   */
  registrarValidacao(relatorio: RelatorioDeValidacao, agora: Date): void {
    if (this._etapa !== 'em-validacao') {
      throw new ErroDeDominio(
        'VALIDACAO_FORA_DA_ETAPA',
        'O relatório de validação só é anexado enquanto a ficha está em validação',
      );
    }
    this._validacao = { ...relatorio, itens: relatorio.itens.map((i) => ({ ...i })) };
    this._atualizadaEm = agora;
  }

  /** Atribui a ficha a uma instituição e, opcionalmente, a um intermediário dela. */
  atribuir(
    atribuicao: Atribuicao,
    autor: Autor,
    agora: Date,
    observacao?: string,
    motivo?: MotivoDaAtribuicao,
  ): void {
    const quem = FichaFamilia.autorValido(autor);
    const instituicaoId = atribuicao.instituicaoId.trim();
    if (!instituicaoId) {
      throw new ErroDeDominio('INSTITUICAO_OBRIGATORIA', 'Informe a instituição');
    }
    const intermediarioId = atribuicao.intermediarioId?.trim();
    const obs = observacao?.trim();
    this._atribuicao = { instituicaoId, ...(intermediarioId ? { intermediarioId } : {}) };
    this._eventos.push({
      tipo: 'ficha-atribuida',
      em: agora,
      autor: quem,
      ...this._atribuicao,
      ...(obs ? { observacao: obs } : {}),
      ...(motivo ? { motivo } : {}),
    });
    this._atualizadaEm = agora;
  }

  /** Ações de regularização (#57), na ordem em que foram criadas. */
  get acoes(): readonly AcaoDeRegularizacao[] {
    return this._acoes;
  }

  /**
   * Abre uma ação para uma pendência: item do checklist não dispensado e ainda não conferido.
   * Nada aqui (nem nas mudanças da ação) altera o documento, a prontidão ou a etapa da ficha.
   */
  criarAcao(entrada: EntradaDeAcao, autor: Autor, agora: Date): AcaoDeRegularizacao {
    const quem = FichaFamilia.autorValido(autor);
    const item = this._checklist.item(entrada.itemId);
    if (!item) {
      throw new ErroDeDominio('ITEM_NAO_ENCONTRADO', 'Item não encontrado no checklist da ficha');
    }
    if (item.dispensa) {
      throw new ErroDeDominio('ITEM_DISPENSADO', 'Item dispensado não tem pendência a resolver');
    }
    if (item.situacao === 'conferido') {
      throw new ErroDeDominio('ITEM_SEM_PENDENCIA', 'O item já está conferido');
    }
    const acao = novaAcao(entrada, agora);
    this._acoes.push(acao);
    this._eventos.push({
      tipo: 'acao-criada',
      em: agora,
      autor: quem,
      acaoId: acao.id,
      itemId: acao.itemId,
      descricao: acao.descricao,
    });
    this._atualizadaEm = agora;
    return acao;
  }

  /** Muda os dados de uma ação aberta; o que mudou fica na linha do tempo (de → para). */
  alterarAcao(id: string, mudancas: AlteracaoDeAcao, autor: Autor, agora: Date): void {
    const quem = FichaFamilia.autorValido(autor);
    const { acao, alteracoes } = aplicarAlteracao(this.acaoEncontrada(id), mudancas, agora);
    if (alteracoes.length === 0) return;
    this.trocarAcao(acao);
    this._eventos.push({
      tipo: 'acao-alterada',
      em: agora,
      autor: quem,
      acaoId: id,
      itemId: acao.itemId,
      alteracoes,
    });
    this._atualizadaEm = agora;
  }

  /** Transição de estado, inclusive conclusão (exige justificativa) e reabertura. */
  mudarEstadoDaAcao(
    id: string,
    para: EstadoDaAcao,
    autor: Autor,
    agora: Date,
    justificativa?: string,
  ): void {
    const quem = FichaFamilia.autorValido(autor);
    const antes = this.acaoEncontrada(id);
    const mudanca = transitarAcao(antes, para, quem, agora, justificativa);
    this.trocarAcao(mudanca.acao);
    this._eventos.push({
      tipo: 'estado-da-acao-alterado',
      em: agora,
      autor: quem,
      acaoId: id,
      itemId: antes.itemId,
      de: antes.estado,
      para,
      ...(mudanca.justificativa ? { justificativa: mudanca.justificativa } : {}),
    });
    this._atualizadaEm = agora;
  }

  andamentoDasAcoes(): AndamentoDasAcoes {
    return resumirAndamento(this._acoes);
  }

  private acaoEncontrada(id: string): AcaoDeRegularizacao {
    const acao = this._acoes.find((a) => a.id === id);
    if (!acao) throw new ErroDeDominio('ACAO_NAO_ENCONTRADA', 'Ação não encontrada nesta ficha');
    return acao;
  }

  private trocarAcao(nova: AcaoDeRegularizacao): void {
    this._acoes = this._acoes.map((a) => (a.id === nova.id ? nova : a));
  }

  /** Impedimentos além da documentação (#76), na ordem em que foram registrados. */
  get impedimentos(): readonly Impedimento[] {
    return this._impedimentos;
  }

  /**
   * Registra um impedimento: o que alguém informou, não uma decisão. Nada aqui (nem nas mudanças do
   * impedimento) altera documento, prontidão documental ou etapa, nem avisa a família.
   */
  registrarImpedimento(entrada: EntradaDeImpedimento, autor: Autor, agora: Date): Impedimento {
    const quem = FichaFamilia.autorValido(autor);
    const impedimento = novoImpedimento(entrada, quem, agora);
    this._impedimentos.push(impedimento);
    this._eventos.push({
      tipo: 'impedimento-registrado',
      em: agora,
      autor: quem,
      impedimentoId: impedimento.id,
      impedimento: impedimento.tipo,
      origem: impedimento.origem,
      estado: impedimento.estado,
      ...(impedimento.justificativa ? { justificativa: impedimento.justificativa } : {}),
    });
    this._atualizadaEm = agora;
    return impedimento;
  }

  /** Muda responsável ou próximo passo de um impedimento aberto; o de → para vai à linha do tempo. */
  alterarImpedimento(
    id: string,
    mudancas: AlteracaoDeImpedimento,
    autor: Autor,
    agora: Date,
  ): void {
    const quem = FichaFamilia.autorValido(autor);
    const antes = this.impedimentoEncontrado(id);
    const { impedimento, alteracoes } = aplicarAlteracaoDeImpedimento(antes, mudancas, agora);
    if (alteracoes.length === 0) return;
    this.trocarImpedimento(impedimento);
    this._eventos.push({
      tipo: 'impedimento-alterado',
      em: agora,
      autor: quem,
      impedimentoId: id,
      impedimento: antes.tipo,
      alteracoes,
    });
    this._atualizadaEm = agora;
  }

  /** Transição de estado (inclusive resolver, descartar e reabrir), com a origem da informação. */
  mudarEstadoDoImpedimento(
    id: string,
    para: EstadoDoImpedimento,
    origem: OrigemDoImpedimento,
    autor: Autor,
    agora: Date,
    justificativa?: string,
  ): void {
    const quem = FichaFamilia.autorValido(autor);
    const antes = this.impedimentoEncontrado(id);
    const mudanca = transitarImpedimento(antes, para, origem, quem, agora, justificativa);
    this.trocarImpedimento(mudanca.impedimento);
    this._eventos.push({
      tipo: 'estado-do-impedimento-alterado',
      em: agora,
      autor: quem,
      impedimentoId: id,
      impedimento: antes.tipo,
      de: antes.estado,
      para,
      origem,
      ...(mudanca.justificativa ? { justificativa: mudanca.justificativa } : {}),
    });
    this._atualizadaEm = agora;
  }

  /** Prontidão documental e impedimentos lado a lado, sem que um decida o outro. */
  resumoDeImpedimentos(): ResumoDeImpedimentos {
    return resumirImpedimentos(this._impedimentos, this.situacaoDoChecklist());
  }

  private impedimentoEncontrado(id: string): Impedimento {
    const impedimento = this._impedimentos.find((i) => i.id === id);
    if (!impedimento) {
      throw new ErroDeDominio(
        'IMPEDIMENTO_NAO_ENCONTRADO',
        'Impedimento não encontrado nesta ficha',
      );
    }
    return impedimento;
  }

  private trocarImpedimento(novo: Impedimento): void {
    this._impedimentos = this._impedimentos.map((i) => (i.id === novo.id ? novo : i));
  }

  /** Avaliações ambientais (#85), uma por imóvel, na ordem em que foram registradas. */
  get avaliacoesAmbientais(): readonly AvaliacaoAmbiental[] {
    return this._avaliacoesAmbientais;
  }

  /**
   * Começa a avaliação ambiental de um imóvel da ficha. Uma ficha pode ter vários imóveis; o mesmo
   * imóvel (mesma descrição e identificador) não é avaliado duas vezes: novas consultas viram novas
   * versões na avaliação existente. Nada aqui muda documento, checklist, etapa ou fala com a família.
   */
  registrarAvaliacaoAmbiental(
    entrada: EntradaDeAvaliacaoAmbiental,
    autor: Autor,
    agora: Date,
  ): AvaliacaoAmbiental {
    const quem = FichaFamilia.autorValido(autor);
    const avaliacao = novaAvaliacaoAmbiental(entrada, quem, agora);
    if (this._avaliacoesAmbientais.some((a) => mesmoImovel(a.imovel, avaliacao.imovel))) {
      throw new ErroDeDominio(
        'IMOVEL_JA_AVALIADO',
        'Este imóvel já tem avaliação ambiental nesta ficha: registre a nova verificação nela',
      );
    }
    this._avaliacoesAmbientais.push(avaliacao);
    this._atualizadaEm = agora;
    return copiarAvaliacaoAmbiental(avaliacao);
  }

  /**
   * Acrescenta uma versão de verificação à avaliação. As anteriores ficam intactas. As evidências só
   * podem apontar itens do checklist desta ficha, e a ação ligada à pendência precisa ser desta ficha.
   * Registrar uma verificação não confere documento e conferir documento não muda a avaliação.
   */
  registrarVerificacaoAmbiental(
    avaliacaoId: string,
    entrada: EntradaDeVerificacaoAmbiental,
    autor: Autor,
    agora: Date,
  ): RegistroDeVerificacaoAmbiental {
    const quem = FichaFamilia.autorValido(autor);
    const avaliacao = this.avaliacaoEncontrada(avaliacaoId);
    const registro = novoRegistroDeVerificacao(
      entrada,
      avaliacao.registros.length + 1,
      {
        itemExiste: (itemId) => this._checklist.itens.some((i) => i.id === itemId),
        acaoExiste: (acaoId) => this._acoes.some((a) => a.id === acaoId),
      },
      quem,
      agora,
    );
    this._avaliacoesAmbientais = this._avaliacoesAmbientais.map((a) =>
      a.id === avaliacaoId
        ? { ...a, registros: [...a.registros, registro], atualizadoEm: agora }
        : a,
    );
    this._atualizadaEm = agora;
    return registro;
  }

  /** Resumo por imóvel e por verificação, sem selo de regularidade. */
  resumoDasAvaliacoesAmbientais(): ResumoDaAvaliacaoAmbiental[] {
    return this._avaliacoesAmbientais.map(resumirAvaliacaoAmbiental);
  }

  avaliacaoAmbiental(id: string): AvaliacaoAmbiental {
    return copiarAvaliacaoAmbiental(this.avaliacaoEncontrada(id));
  }

  private avaliacaoEncontrada(id: string): AvaliacaoAmbiental {
    const avaliacao = this._avaliacoesAmbientais.find((a) => a.id === id);
    if (!avaliacao) {
      throw new ErroDeDominio(
        'AVALIACAO_AMBIENTAL_NAO_ENCONTRADA',
        'Avaliação ambiental não encontrada nesta ficha',
      );
    }
    return avaliacao;
  }

  /** Quando o convite ao WhatsApp foi enviado, se já foi. Ele só é enviado uma vez por ficha. */
  get boasVindasEnviadasEm(): Date | undefined {
    return this._eventos.find((e) => e.tipo === 'boas-vindas-enviada')?.em;
  }

  /**
   * Registra que o convite ao WhatsApp foi enviado ao telefone da ficha, com o consentimento
   * declarado por `autor` (quem atendeu a família). Só uma vez por ficha.
   */
  registrarBoasVindas(autor: Autor, agora: Date): void {
    const quem = FichaFamilia.autorValido(autor);
    if (this.boasVindasEnviadasEm) {
      throw new ErroDeDominio(
        'BOAS_VINDAS_JA_ENVIADAS',
        'As boas-vindas já foram enviadas para esta ficha',
      );
    }
    this._eventos.push({
      tipo: 'boas-vindas-enviada',
      em: agora,
      autor: quem,
      telefone: this.telefone.valor,
      consentimentoConfirmadoPor: quem,
    });
    this._atualizadaEm = agora;
  }

  private static autorValido(autor: Autor): Autor {
    const quem = autor.trim();
    if (!quem) throw new ErroDeDominio('AUTOR_OBRIGATORIO', 'Informe quem fez a ação');
    return quem;
  }

  registrarDado<C extends NomeDoCampo>(
    campo: C,
    valor: EntradaDoCampo[C],
    origem: OrigemDoDado,
    agora: Date,
    opcoes?: OpcoesDoRegistro,
    autor: Autor = origem === 'intermediario' ? AUTOR_SISTEMA : AUTOR_AGRICULTOR,
  ): void {
    this.dados.registrar(campo, valor, origem, agora, opcoes);
    this._eventos.push({
      tipo: 'dado-alterado',
      em: agora,
      autor: FichaFamilia.autorValido(autor),
      campo,
      acao: 'registrado',
    });
    this._atualizadaEm = agora;
  }

  marcarDadoParaPerguntar(campo: NomeDoCampo, agora: Date): void {
    this.dados.marcarParaPerguntar(campo);
    this._atualizadaEm = agora;
  }

  confirmarDado(
    campo: NomeDoCampo,
    por: QuemConfirma,
    agora: Date,
    autor: Autor = por === 'intermediario' ? AUTOR_SISTEMA : AUTOR_AGRICULTOR,
  ): void {
    this.dados.confirmar(campo, por, agora);
    this._eventos.push({
      tipo: 'dado-alterado',
      em: agora,
      autor: FichaFamilia.autorValido(autor),
      campo,
      acao: 'confirmado',
    });
    this._atualizadaEm = agora;
  }

  get devolutivaPendente(): NomeDoCampo[] {
    return [...this._devolutivaPendente];
  }

  pedirConfirmacaoDosDados(campos: readonly NomeDoCampo[], agora: Date): void {
    this._devolutivaPendente = [...campos];
    this._atualizadaEm = agora;
  }

  /**
   * SIM confirma os campos devolvidos como `confirmado-pelo-agricultor`; NÃO os reabre. Campo que o
   * intermediário conferiu nesse intervalo não muda.
   */
  responderDevolutiva(certo: boolean, agora: Date): void {
    for (const campo of this._devolutivaPendente) {
      if (this.dados.campo(campo)?.confirmacao !== 'rascunho') continue;
      if (certo) this.confirmarDado(campo, 'agricultor', agora);
      else this.dados.contestar(campo);
    }
    this.encerrarDevolutiva(agora);
  }

  /** A conversa seguiu sem resposta: os campos continuam rascunho. */
  encerrarDevolutiva(agora: Date): void {
    this._devolutivaPendente = [];
    this._atualizadaEm = agora;
  }

  /**
   * Guarda na linha do tempo uma mensagem que o agricultor mandou.
   * `encaminhada`: foi passada para uma pessoa e fica em destaque até alguém responder.
   */
  registrarMensagemRecebida(
    mensagem: {
      texto: string;
      formato: FormatoDaMensagem;
      encaminhada: boolean;
      /** Id da mensagem no WhatsApp, para não registrar duas vezes a mesma entrega. */
      idExterno?: string;
    },
    agora: Date,
  ): void {
    this._eventos.push({
      tipo: 'mensagem-recebida',
      em: agora,
      autor: AUTOR_AGRICULTOR,
      formato: mensagem.formato,
      texto: Cpf.mascararEmTexto(mensagem.texto),
      ...(mensagem.idExterno ? { idExterno: mensagem.idExterno } : {}),
      encaminhada: mensagem.encaminhada,
    });
    this._atualizadaEm = agora;
  }

  /** Esta mensagem do WhatsApp (id do WhatsApp) já foi registrada na linha do tempo? */
  jaRegistrouMensagem(idExterno: string): boolean {
    return this._eventos.some((e) => e.tipo === 'mensagem-recebida' && e.idExterno === idExterno);
  }

  /** Guarda uma mensagem do bot ou aviso automático enviado ao agricultor. Não encerra o destaque. */
  registrarMensagemAutomatica(texto: string, agora: Date): void {
    this._eventos.push({
      tipo: 'mensagem-enviada',
      em: agora,
      autor: AUTOR_SISTEMA,
      texto: Cpf.mascararEmTexto(texto),
      automatica: true,
    });
    this._atualizadaEm = agora;
  }

  /**
   * Resposta de uma pessoa ao agricultor: encerra o destaque das mensagens encaminhadas.
   * Devolve o texto normalizado (sem espaços nas pontas), que é o que deve ser enviado ao agricultor.
   * O que fica na linha do tempo tem CPF mascarado.
   */
  responderAoAgricultor(texto: string, autor: Autor, agora: Date): string {
    const quem = FichaFamilia.autorValido(autor);
    const conteudo = texto.trim();
    if (!conteudo) throw new ErroDeDominio('MENSAGEM_VAZIA', 'Escreva a mensagem para a família');
    if (conteudo.length > TAMANHO_MAXIMO_DA_MENSAGEM) {
      throw new ErroDeDominio(
        'MENSAGEM_LONGA_DEMAIS',
        `A mensagem pode ter no máximo ${TAMANHO_MAXIMO_DA_MENSAGEM} caracteres`,
      );
    }
    this._eventos.push({
      tipo: 'mensagem-enviada',
      em: agora,
      autor: quem,
      texto: Cpf.mascararEmTexto(conteudo),
      automatica: false,
    });
    // Quem assumiu a conversa encerra a pergunta do bot: um "sim" depois não confirma nada.
    this._devolutivaPendente = [];
    this._botDevolvidoEm = undefined;
    this._atualizadaEm = agora;
    return conteudo;
  }

  /**
   * Até quando o bot fica calado porque um técnico está conversando (#124): 24 horas depois da última
   * mensagem de uma pessoa. `undefined` se ninguém escreveu ou se a conversa foi devolvida ao bot.
   */
  get fimDaPausaDoBot(): Date | undefined {
    for (let i = this._eventos.length - 1; i >= 0; i--) {
      const e = this._eventos[i]!;
      if (e.tipo !== 'mensagem-enviada' || e.automatica) continue;
      if (this._botDevolvidoEm && this._botDevolvidoEm >= e.em) return undefined;
      return new Date(e.em.getTime() + HORAS_DE_PAUSA_DO_BOT * 3_600_000);
    }
    return undefined;
  }

  botPausado(agora: Date): boolean {
    const fim = this.fimDaPausaDoBot;
    return !!fim && agora < fim;
  }

  devolverAoBot(agora: Date): void {
    this._botDevolvidoEm = agora;
    this._atualizadaEm = agora;
  }

  /**
   * Há mensagem encaminhada para uma pessoa sem resposta de uma pessoa depois dela?
   * Respostas automáticas do bot não contam.
   */
  get aguardandoResposta(): boolean {
    for (let i = this._eventos.length - 1; i >= 0; i--) {
      const e = this._eventos[i]!;
      if (e.tipo === 'mensagem-enviada' && !e.automatica) return false;
      if (e.tipo === 'mensagem-recebida' && e.encaminhada) return true;
    }
    return false;
  }

  /** Alguma vez a família pediu uma pessoa (ajuda, pedido sobre um assunto ou exclusão de dados)? */
  get pediuUmaPessoa(): boolean {
    return this._eventos.some(
      (e) =>
        e.tipo === 'exclusao-de-dados-pedida' || (e.tipo === 'mensagem-recebida' && e.encaminhada),
    );
  }

  /**
   * "Um passo por vez": a família vê só o próximo documento a resolver.
   * Irregular vem antes de pendente, porque é o que trava o crédito agora.
   */
  proximoPasso(): ItemDoChecklist | undefined {
    return this._checklist.proximoPasso();
  }

  /**
   * De quem é a próxima ação sobre os documentos. Enviado não é conferido: sem nada pendente ou
   * irregular, a lista só está concluída quando uma pessoa conferiu tudo.
   */
  situacaoDoChecklist(): SituacaoDoChecklist {
    if (this.proximoPasso()) return 'com-a-familia';
    return this._checklist.ativos.some((d) => d.situacao === 'enviado')
      ? 'aguardando-conferencia'
      : 'concluido';
  }

  /** Percentual de documentos conferidos (0 a 100). */
  progresso(): number {
    return this._checklist.progresso();
  }

  foto(): FotoDaFicha {
    return {
      id: this.id,
      nomeResponsavel: this._nomeResponsavel,
      telefone: this.telefone.valor,
      ...(this._cpf ? { cpf: this._cpf.valor } : {}),
      municipio: this._municipio,
      uf: this.uf,
      origem: this.origem,
      checklist: this._checklist.foto(),
      documentos: this.documentos,
      dadosCadastrais: this.dados.foto(),
      etapa: this._etapa,
      ...(this._atribuicao ?? {}),
      eventos: [...this._eventos],
      ...(this._consentimentoPedidoEm
        ? { consentimentoPedidoEm: this._consentimentoPedidoEm }
        : {}),
      ...(this._consentimento ? { consentimento: { ...this._consentimento } } : {}),
      ...(this._opcoesDosArquivos ? { opcoesDosArquivos: [...this._opcoesDosArquivos] } : {}),
      ...(this._arquivosSemTipo.length ? { arquivosSemTipo: [...this._arquivosSemTipo] } : {}),
      ...(this._devolutivaPendente.length ? { devolutivaPendente: this.devolutivaPendente } : {}),
      ...(this._validacao
        ? {
            validacao: {
              ...this._validacao,
              itens: this._validacao.itens.map((i) => ({ ...i })),
            },
          }
        : {}),
      ...(this._nomeInformado ? { nomeInformado: true } : {}),
      ...(this._identificacaoConfirmada ? { identificacaoConfirmada: true } : {}),
      ...(this._pedidoDeServico ? { pedidoDeServico: { ...this._pedidoDeServico } } : {}),
      ...(this._coleta.puladas.length || this._coleta.falha
        ? { coleta: { ...this._coleta, puladas: [...this._coleta.puladas] } }
        : {}),
      ...(this._botDevolvidoEm ? { botDevolvidoEm: this._botDevolvidoEm } : {}),
      ...(this._relatosRetidos.length ? { relatosRetidos: [...this._relatosRetidos] } : {}),
      ...(this._historia ? { historia: { ...this._historia } } : {}),
      ...(this._acoes.length ? { acoes: this._acoes.map(FichaFamilia.copiarAcao) } : {}),
      ...(this._impedimentos.length
        ? { impedimentos: this._impedimentos.map(FichaFamilia.copiarImpedimento) }
        : {}),
      ...(this._avaliacoesAmbientais.length
        ? { avaliacoesAmbientais: this._avaliacoesAmbientais.map(copiarAvaliacaoAmbiental) }
        : {}),
      ...(this._origemDoMunicipio ? { origemDoMunicipio: this._origemDoMunicipio } : {}),
      ...(this._localizacao ? { localizacao: { ...this._localizacao } } : {}),
      ...(this._convite ? { convite: { ...this._convite } } : {}),
      ...(this._escolhaDeInstituicao.length
        ? { escolhaDeInstituicao: [...this._escolhaDeInstituicao] }
        : {}),
      criadaEm: this.criadaEm,
      atualizadaEm: this._atualizadaEm,
    };
  }
}
