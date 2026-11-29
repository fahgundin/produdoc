import type { Usuario } from '@produdoc/dominio';

/** Porta de saída: usuários da plataforma do intermediário. */
export interface RepositorioDeUsuarios {
  salvar(usuario: Usuario): Promise<void>;
  buscarPorId(id: string): Promise<Usuario | undefined>;
  /** E-mail já normalizado (minúsculas). */
  buscarPorEmail(email: string): Promise<Usuario | undefined>;
  /** Todos os usuários da instituição, ativos ou não, em ordem de nome. */
  listarDaInstituicao(instituicaoId: string): Promise<Usuario[]>;
}

/** Porta de saída: cifra e confere senhas. A senha em texto nunca é guardada nem logada. */
export interface CifradorDeSenha {
  cifrar(senha: string): Promise<string>;
  conferir(senha: string, cifrada: string): Promise<boolean>;
}

/** Porta de saída: emite e valida sessões (tokens opacos para o núcleo). */
export interface Sessoes {
  emitir(usuarioId: string): Promise<{ token: string; expiraEm: Date }>;
  /** Devolve o id do usuário, ou `undefined` se o token for inválido ou estiver vencido. */
  validar(token: string): Promise<string | undefined>;
}

export type AcaoAuditada = 'visualizou' | 'alterou';

export interface RegistroDeAcesso {
  fichaId: string;
  usuarioId: string;
  acao: AcaoAuditada;
  em: Date;
}

/** Porta de saída: trilha de quem acessou cada ficha (LGPD). Append-only. */
export interface TrilhaDeAuditoria {
  registrar(registro: RegistroDeAcesso): Promise<void>;
  daFicha(fichaId: string): Promise<RegistroDeAcesso[]>;
}
