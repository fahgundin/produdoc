import { Cpf } from '../compartilhado/cpf';
import { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { Telefone } from '../compartilhado/telefone';
import {
  DadosCadastrais,
  type EntradaDoCampo,
  type FotoDosDadosCadastrais,
  type NomeDoCampo,
  type OrigemDoDado,
  type QuemConfirma,
} from './dados-cadastrais';
import {
  TIPOS_DE_DOCUMENTO,
  type Documento,
  type SituacaoDeDocumento,
  type TipoDeDocumento,
} from './documento';

/** Por onde a ficha nasceu. A ficha pode ser criada sem WhatsApp, direto pelo intermediário. */
export type OrigemDaFicha = 'whatsapp' | 'painel';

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
      ...(observacao?.trim() ? { observacao: observacao.trim() } : {}),
    });
    this._atualizadaEm = agora;
  }

  registrarDado<C extends NomeDoCampo>(
    campo: C,
    valor: EntradaDoCampo[C],
    origem: OrigemDoDado,
    agora: Date,
  ): void {
    this.dados.registrar(campo, valor, origem, agora);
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
      criadaEm: this.criadaEm,
      atualizadaEm: this._atualizadaEm,
    };
  }
}
