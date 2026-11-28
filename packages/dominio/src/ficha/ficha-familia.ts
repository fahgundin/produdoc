import {
  ETAPA_INICIAL,
  TRANSICOES,
  type Atribuicao,
  type Autor,
  type Etapa,
  type EventoDaFicha,
  type OrigemDaFicha,
} from './acompanhamento';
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
import {
  TIPOS_DE_DOCUMENTO,
  type Documento,
  type SituacaoDeDocumento,
  type TipoDeDocumento,
} from './documento';

export type { OrigemDaFicha };

/** Resposta do agricultor ao pedido de consentimento (LGPD, #9). */
export interface Consentimento {
  aceito: boolean;
  em: Date;
  versao: string;
  canal: 'whatsapp';
}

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
  documentos: Documento[];
  dadosCadastrais: FotoDosDadosCadastrais;
  etapa: Etapa;
  instituicaoId?: string;
  intermediarioId?: string;
  eventos: EventoDaFicha[];
  consentimentoPedidoEm?: Date;
  consentimento?: Consentimento;
  arquivoSemTipo?: string;
  criadaEm: Date;
  atualizadaEm: Date;
}

/**
 * Ficha da família agricultora: o registro único alimentado pelo WhatsApp (agricultor)
 * e pelo painel (intermediário). É o agregado raiz do domínio.
 */
export class FichaFamilia {
  private constructor(
    readonly id: string,
    private _nomeResponsavel: string,
    readonly telefone: Telefone,
    private _cpf: Cpf | undefined,
    readonly municipio: string,
    readonly uf: string,
    readonly origem: OrigemDaFicha,
    private readonly _documentos: Map<TipoDeDocumento, Documento>,
    /** Dados da família e da propriedade, cada um com origem e confirmação. */
    readonly dados: DadosCadastrais,
    readonly criadaEm: Date,
    private _atualizadaEm: Date,
    private _etapa: Etapa,
    private _atribuicao: Atribuicao | undefined,
    private readonly _eventos: EventoDaFicha[],
    private _consentimentoPedidoEm?: Date,
    private _consentimento?: Consentimento,
    private _arquivoSemTipo?: string,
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
    const documentos = new Map<TipoDeDocumento, Documento>(
      TIPOS_DE_DOCUMENTO.map((tipo) => [
        tipo,
        { tipo, situacao: 'pendente', atualizadoEm: dados.agora },
      ]),
    );
    return new FichaFamilia(
      dados.id,
      nome,
      Telefone.criar(dados.telefone),
      dados.cpf ? Cpf.criar(dados.cpf) : undefined,
      dados.municipio.trim(),
      uf,
      dados.origem,
      documentos,
      DadosCadastrais.vazio(),
      dados.agora,
      dados.agora,
      ETAPA_INICIAL[dados.origem],
      undefined,
      [{ tipo: 'ficha-criada', em: dados.agora, autor: 'sistema', origem: dados.origem }],
    );
  }

  /** Reconstrói a partir da persistência. Não revalida regras de criação. */
  static restaurar(foto: FotoDaFicha): FichaFamilia {
    return new FichaFamilia(
      foto.id,
      foto.nomeResponsavel,
      Telefone.criar(foto.telefone),
      foto.cpf ? Cpf.criar(foto.cpf) : undefined,
      foto.municipio,
      foto.uf,
      foto.origem,
      new Map(foto.documentos.map((d) => [d.tipo, d])),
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
      foto.arquivoSemTipo,
    );
  }

  get nomeResponsavel(): string {
    return this._nomeResponsavel;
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

  /** Sem aceite, o sistema não guarda áudio nem extrai dados da família. */
  get consentiu(): boolean {
    return this._consentimento?.aceito === true;
  }

  marcarConsentimentoPedido(agora: Date): void {
    this._consentimentoPedidoEm = agora;
    this._atualizadaEm = agora;
  }

  registrarConsentimento(consentimento: Consentimento): void {
    this._consentimento = { ...consentimento };
    this._atualizadaEm = consentimento.em;
  }

  /** Revoga o aceite e deixa o pedido na linha do tempo, para o intermediário apagar os dados. */
  pedirExclusaoDosDados(agora: Date): void {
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

  get documentos(): Documento[] {
    return TIPOS_DE_DOCUMENTO.map((tipo) => this._documentos.get(tipo)!);
  }

  atualizarDocumento(
    tipo: TipoDeDocumento,
    situacao: SituacaoDeDocumento,
    agora: Date,
    observacao?: string,
  ): void {
    if (situacao === 'irregular' && !observacao?.trim()) {
      throw new ErroDeDominio(
        'OBSERVACAO_OBRIGATORIA',
        'Documento irregular precisa de observação explicando o problema',
      );
    }
    this._documentos.set(tipo, {
      tipo,
      situacao,
      atualizadoEm: agora,
      ...this.anexoDe(tipo),
      ...(observacao?.trim() ? { observacao: observacao.trim() } : {}),
    });
    this._atualizadaEm = agora;
  }

  /** Arquivo recebido da família. Não desfaz a conferência já feita por uma pessoa. */
  anexarDocumento(tipo: TipoDeDocumento, anexo: string, agora: Date): void {
    const atual = this._documentos.get(tipo)!;
    this._documentos.set(tipo, {
      tipo,
      situacao: atual.situacao === 'conferido' ? 'conferido' : 'enviado',
      atualizadoEm: agora,
      anexo,
    });
    this._arquivoSemTipo = undefined;
    this._atualizadaEm = agora;
  }

  /** Arquivo que ainda não se sabe qual documento é; a família é perguntada. */
  get arquivoSemTipo(): string | undefined {
    return this._arquivoSemTipo;
  }

  guardarArquivoSemTipo(anexo: string, agora: Date): void {
    this._arquivoSemTipo = anexo;
    this._atualizadaEm = agora;
  }

  private anexoDe(tipo: TipoDeDocumento): { anexo?: string } {
    const anexo = this._documentos.get(tipo)?.anexo;
    return anexo ? { anexo } : {};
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
    if (
      para === 'pronto-para-proposta' &&
      this.documentos.some((d) => d.situacao !== 'conferido')
    ) {
      throw new ErroDeDominio(
        'PENDENCIAS_ABERTAS',
        'Só fica pronta para proposta com todos os documentos conferidos',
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

  /** Atribui a ficha a uma instituição e, opcionalmente, a um intermediário dela. */
  atribuir(atribuicao: Atribuicao, autor: Autor, agora: Date, observacao?: string): void {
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
    });
    this._atualizadaEm = agora;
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
  ): void {
    this.dados.registrar(campo, valor, origem, agora, opcoes);
    this._atualizadaEm = agora;
  }

  confirmarDado(campo: NomeDoCampo, por: QuemConfirma, agora: Date): void {
    this.dados.confirmar(campo, por, agora);
    this._atualizadaEm = agora;
  }

  /**
   * "Um passo por vez": a família vê só o próximo documento a resolver.
   * Irregular vem antes de pendente, porque é o que trava o crédito agora.
   */
  proximoPasso(): Documento | undefined {
    const docs = this.documentos;
    return (
      docs.find((d) => d.situacao === 'irregular') ?? docs.find((d) => d.situacao === 'pendente')
    );
  }

  /** Percentual de documentos conferidos (0 a 100). */
  progresso(): number {
    const docs = this.documentos;
    const conferidos = docs.filter((d) => d.situacao === 'conferido').length;
    return Math.round((conferidos / docs.length) * 100);
  }

  foto(): FotoDaFicha {
    return {
      id: this.id,
      nomeResponsavel: this._nomeResponsavel,
      telefone: this.telefone.valor,
      ...(this._cpf ? { cpf: this._cpf.valor } : {}),
      municipio: this.municipio,
      uf: this.uf,
      origem: this.origem,
      documentos: this.documentos,
      dadosCadastrais: this.dados.foto(),
      etapa: this._etapa,
      ...(this._atribuicao ?? {}),
      eventos: [...this._eventos],
      ...(this._consentimentoPedidoEm
        ? { consentimentoPedidoEm: this._consentimentoPedidoEm }
        : {}),
      ...(this._consentimento ? { consentimento: { ...this._consentimento } } : {}),
      ...(this._arquivoSemTipo ? { arquivoSemTipo: this._arquivoSemTipo } : {}),
      criadaEm: this.criadaEm,
      atualizadaEm: this._atualizadaEm,
    };
  }
}
