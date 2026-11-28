import { Usuario } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import {
  CifradorDeSenhaFalso,
  RepositorioDeUsuariosEmMemoria,
  SessoesEmMemoria,
} from '../testes/dubles';
import { Entrar, IdentificarSessao } from './sessao';

const montar = async () => {
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  const cifrador = new CifradorDeSenhaFalso();
  const sessoes = new SessoesEmMemoria();
  const tecnica = Usuario.criar({
    id: 'u1',
    nome: 'Técnica Exemplo',
    email: 'tecnica@exemplo.org',
    instituicaoId: 'coop-1',
    papel: 'intermediario',
    senhaCifrada: await cifrador.cifrar('senha-certa'),
  });
  await usuarios.salvar(tecnica);
  return {
    usuarios,
    sessoes,
    entrar: new Entrar(usuarios, cifrador, sessoes),
    identificar: new IdentificarSessao(usuarios, sessoes),
  };
};

describe('Entrar', () => {
  it('com e-mail (em qualquer caixa) e senha corretos emite sessão', async () => {
    const { entrar } = await montar();
    const r = await entrar.executar({ email: ' Tecnica@Exemplo.org', senha: 'senha-certa' });
    expect(r.token).toBe('token-1');
    expect(r.usuario.id).toBe('u1');
  });

  it.each([
    ['tecnica@exemplo.org', 'senha-errada'],
    ['ninguem@exemplo.org', 'senha-certa'],
    ['nao-e-email', 'senha-certa'],
  ])('%s / %s → CREDENCIAIS_INVALIDAS (mesma resposta para todos)', async (email, senha) => {
    const { entrar } = await montar();
    await expect(entrar.executar({ email, senha })).rejects.toMatchObject({
      codigo: 'CREDENCIAIS_INVALIDAS',
    });
  });

  it('usuário desativado não entra', async () => {
    const { entrar, usuarios } = await montar();
    const u = (await usuarios.buscarPorId('u1'))!;
    u.desativar();
    await usuarios.salvar(u);
    await expect(
      entrar.executar({ email: 'tecnica@exemplo.org', senha: 'senha-certa' }),
    ).rejects.toMatchObject({
      codigo: 'CREDENCIAIS_INVALIDAS',
    });
  });
});

describe('IdentificarSessao', () => {
  it('token válido vira ator com a instituição e o papel do usuário', async () => {
    const { entrar, identificar } = await montar();
    const { token } = await entrar.executar({ email: 'tecnica@exemplo.org', senha: 'senha-certa' });
    expect((await identificar.executar(token)).ator).toEqual({
      usuarioId: 'u1',
      instituicaoId: 'coop-1',
      papel: 'intermediario',
    });
  });

  it.each([undefined, '', 'token-inventado'])('token %o → SESSAO_INVALIDA', async (token) => {
    const { identificar } = await montar();
    await expect(identificar.executar(token)).rejects.toMatchObject({ codigo: 'SESSAO_INVALIDA' });
  });

  it('usuário desativado depois do login perde a sessão', async () => {
    const { entrar, identificar, usuarios } = await montar();
    const { token } = await entrar.executar({ email: 'tecnica@exemplo.org', senha: 'senha-certa' });
    const u = (await usuarios.buscarPorId('u1'))!;
    u.desativar();
    await usuarios.salvar(u);
    await expect(identificar.executar(token)).rejects.toMatchObject({ codigo: 'SESSAO_INVALIDA' });
  });
});
