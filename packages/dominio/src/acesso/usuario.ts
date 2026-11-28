import { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { AUTOR_AGRICULTOR, AUTOR_SISTEMA } from '../ficha/acompanhamento';
import { Email } from './email';

/**
 * intermediario                → vê e trabalha as fichas da própria instituição e assume leads
 * administrador-da-instituicao → além disso, distribui fichas entre colegas e vê a trilha de acesso
 */
export const PAPEIS = ['intermediario', 'administrador-da-instituicao'] as const;
export type Papel = (typeof PAPEIS)[number];

export interface DadosNovoUsuario {
  id: string;
  nome: string;
  email: string;
  instituicaoId: string;
  papel: Papel;
  /** Senha já cifrada pela porta `CifradorDeSenha`. O domínio nunca vê a senha em texto. */
  senhaCifrada: string;
}

export interface FotoDoUsuario extends DadosNovoUsuario {
  ativo: boolean;
}

/** Usuário da plataforma do intermediário (técnico, consultor, gerente). */
export class Usuario {
  private constructor(
    readonly id: string,
    readonly nome: string,
    readonly email: Email,
    readonly instituicaoId: string,
    readonly papel: Papel,
    readonly senhaCifrada: string,
    private _ativo: boolean,
  ) {}

  static criar(d: DadosNovoUsuario): Usuario {
    // `sistema` e `agricultor` são autores reservados da linha do tempo: um usuário com esse id se confundiria com eles.
    if ([AUTOR_SISTEMA, AUTOR_AGRICULTOR].includes(d.id.trim().toLowerCase())) {
      throw new ErroDeDominio('ID_RESERVADO', 'Este id de usuário é reservado pela plataforma');
    }
    const nome = d.nome.trim();
    if (nome.length < 2) throw new ErroDeDominio('NOME_INVALIDO', 'Nome é obrigatório');
    const instituicaoId = d.instituicaoId.trim();
    if (!instituicaoId) throw new ErroDeDominio('INSTITUICAO_OBRIGATORIA', 'Informe a instituição');
    if (!PAPEIS.includes(d.papel)) throw new ErroDeDominio('PAPEL_INVALIDO', 'Papel inválido');
    if (!d.senhaCifrada) throw new ErroDeDominio('SENHA_OBRIGATORIA', 'Senha é obrigatória');
    return new Usuario(
      d.id,
      nome,
      Email.criar(d.email),
      instituicaoId,
      d.papel,
      d.senhaCifrada,
      true,
    );
  }

  static restaurar(f: FotoDoUsuario): Usuario {
    return new Usuario(
      f.id,
      f.nome,
      Email.criar(f.email),
      f.instituicaoId,
      f.papel,
      f.senhaCifrada,
      f.ativo,
    );
  }

  get ativo(): boolean {
    return this._ativo;
  }

  ehAdministrador(): boolean {
    return this.papel === 'administrador-da-instituicao';
  }

  desativar(): void {
    this._ativo = false;
  }

  foto(): FotoDoUsuario {
    return {
      id: this.id,
      nome: this.nome,
      email: this.email.valor,
      instituicaoId: this.instituicaoId,
      papel: this.papel,
      senhaCifrada: this.senhaCifrada,
      ativo: this._ativo,
    };
  }
}
