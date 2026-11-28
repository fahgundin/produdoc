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
  /** Laudo do validador (#26). Ausente em fotos antigas e em fichas que ainda não foram validadas. */
  validacao?: RelatorioDeValidacao;
  criadaEm: Date;
  atualizadaEm: Date;
}

/**
 * Ficha da família agricultora: o registro único alimentado pelo WhatsApp (agricultor)
 * e pelo painel (intermediário). É o agregado raiz do domínio.
 */
export type SituacaoDoChecklist = 'com-a-familia' | 'aguardando-conferencia' | 'concluido';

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
    private _arquivosSemTipo: string[] = [],
    private _validacao: RelatorioDeValidacao | undefined = undefined,
    private _nomeInformado = false,
    private _identificacaoConfirmada = false,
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
      [{ tipo: 'ficha-criada', em: dados.agora, autor: AUTOR_SISTEMA, origem: dados.origem }],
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
      new Map(foto.documentos.map((d) => [d.tipo, FichaFamilia.comAnexosEmLista(d)])),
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
      this._documentos.get('cpf')!.situacao === 'enviado'
    );
  }

  /** NÃO descarta o nome e o CPF informados, para a família dizer de novo. */
  responderIdentificacao(correta: boolean, agora: Date): void {
    if (correta) {
      this._identificacaoConfirmada = true;
    } else {
      this._nomeInformado = false;
      this._cpf = undefined;
      this.atualizarDocumento('cpf', 'pendente', agora, undefined, AUTOR_AGRICULTOR);
    }
    this._atualizadaEm = agora;
  }

  /** Relatório do validador anexado à ficha, se já foi validada. */
  get validacao(): RelatorioDeValidacao | undefined {
    return this._validacao;
  }

  get documentos(): Documento[] {
    return TIPOS_DE_DOCUMENTO.map((tipo) => this._documentos.get(tipo)!);
  }

  atualizarDocumento(
    tipo: TipoDeDocumento,
    situacao: SituacaoDeDocumento,
    agora: Date,
    observacao?: string,
    autor: Autor = AUTOR_SISTEMA,
  ): void {
    if (situacao === 'irregular' && !observacao?.trim()) {
      throw new ErroDeDominio(
        'OBSERVACAO_OBRIGATORIA',
        'Documento irregular precisa de observação explicando o problema',
      );
    }
    const quem = FichaFamilia.autorValido(autor);
    const antes = this._documentos.get(tipo);
    const obs = observacao?.trim();
    this._documentos.set(tipo, {
      tipo,
      situacao,
      atualizadoEm: agora,
      ...(antes?.anexos ? { anexos: antes.anexos } : {}),
      ...(obs ? { observacao: obs } : {}),
    });
    if (antes && (antes.situacao !== situacao || antes.observacao !== obs)) {
      this._eventos.push({
        tipo: 'documento-alterado',
        em: agora,
        autor: quem,
        documento: tipo,
        de: antes.situacao,
        para: situacao,
        ...(obs ? { observacao: obs } : {}),
      });
    }
    this._atualizadaEm = agora;
  }

  /**
   * CPF que a própria família escreveu ou falou: fica `enviado`, para uma pessoa conferir.
   * Não troca um CPF diferente já cadastrado (a menos que ele esteja irregular): devolve `false`.
   */
  informarCpf(cpf: Cpf, agora: Date): boolean {
    const { situacao } = this._documentos.get('cpf')!;
    if (this._cpf && this._cpf.valor !== cpf.valor && situacao !== 'irregular') return false;
    this._cpf = cpf;
    if (situacao !== 'conferido') {
      this.atualizarDocumento('cpf', 'enviado', agora, undefined, AUTOR_AGRICULTOR);
    }
    this._atualizadaEm = agora;
    return true;
  }

  /**
   * Arquivo recebido da família. Soma aos que já chegaram (nada é substituído) e não desfaz a
   * conferência já feita por uma pessoa.
   */
  anexarDocumento(tipo: TipoDeDocumento, anexo: string, agora: Date): void {
    const atual = this._documentos.get(tipo)!;
    this._documentos.set(tipo, {
      tipo,
      situacao: atual.situacao === 'conferido' ? 'conferido' : 'enviado',
      atualizadoEm: agora,
      anexos: [...new Set([...(atual.anexos ?? []), anexo])],
    });
    this._atualizadaEm = agora;
  }

  /** Arquivos que ainda não se sabe qual documento são; a família é perguntada. */
  get arquivosSemTipo(): readonly string[] {
    return this._arquivosSemTipo;
  }

  guardarArquivoSemTipo(anexo: string, agora: Date): void {
    this._arquivosSemTipo = [...new Set([...this._arquivosSemTipo, anexo])];
    this._atualizadaEm = agora;
  }

  /** A família disse o que são os arquivos pendentes (frente e verso, por exemplo). */
  classificarArquivosSemTipo(tipo: TipoDeDocumento, agora: Date): void {
    for (const anexo of this._arquivosSemTipo) this.anexarDocumento(tipo, anexo, agora);
    this._arquivosSemTipo = [];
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
    this._atualizadaEm = agora;
    return conteudo;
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

  /**
   * De quem é a próxima ação sobre os documentos. Enviado não é conferido: sem nada pendente ou
   * irregular, a lista só está concluída quando uma pessoa conferiu tudo.
   */
  situacaoDoChecklist(): SituacaoDoChecklist {
    if (this.proximoPasso()) return 'com-a-familia';
    return this.documentos.some((d) => d.situacao === 'enviado')
      ? 'aguardando-conferencia'
      : 'concluido';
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
      ...(this._arquivosSemTipo.length ? { arquivosSemTipo: [...this._arquivosSemTipo] } : {}),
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
      criadaEm: this.criadaEm,
      atualizadaEm: this._atualizadaEm,
    };
  }
}
