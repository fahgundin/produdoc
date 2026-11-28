import type { Usuario } from '@produdoc/dominio';
import { Email } from '@produdoc/dominio';
import type { Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { CifradorDeSenha, RepositorioDeUsuarios, Sessoes } from '../portas/acesso';

const credenciaisInvalidas = () =>
  new ErroDeAplicacao('CREDENCIAIS_INVALIDAS', 'E-mail ou senha incorretos');

/** Login do intermediário. A mesma mensagem para e-mail inexistente, senha errada ou usuário inativo. */
export class Entrar {
  constructor(
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly cifrador: CifradorDeSenha,
    private readonly sessoes: Sessoes,
  ) {}

  async executar(entrada: { email: string; senha: string }) {
    let email: string;
    try {
      email = Email.criar(entrada.email).valor;
    } catch {
      throw credenciaisInvalidas();
    }
    const usuario = await this.usuarios.buscarPorEmail(email);
    const confere = usuario
      ? await this.cifrador.conferir(entrada.senha, usuario.senhaCifrada)
      : false;
    if (!usuario || !confere || !usuario.ativo) throw credenciaisInvalidas();
    const { token, expiraEm } = await this.sessoes.emitir(usuario.id);
    return { token, expiraEm, usuario };
  }
}

/** Transforma o token da requisição no ator autenticado. */
export class IdentificarSessao {
  constructor(
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly sessoes: Sessoes,
  ) {}

  async executar(token: string | undefined): Promise<{ ator: Ator; usuario: Usuario }> {
    const usuarioId = token ? await this.sessoes.validar(token) : undefined;
    const usuario = usuarioId ? await this.usuarios.buscarPorId(usuarioId) : undefined;
    if (!usuario?.ativo) throw new ErroDeAplicacao('SESSAO_INVALIDA', 'Entre novamente');
    return {
      usuario,
      ator: { usuarioId: usuario.id, instituicaoId: usuario.instituicaoId, papel: usuario.papel },
    };
  }
}
