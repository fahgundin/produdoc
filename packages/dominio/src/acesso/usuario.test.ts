import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { Email } from './email';
import { Usuario, type DadosNovoUsuario } from './usuario';

const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

const dados = (extra: Partial<DadosNovoUsuario> = {}): DadosNovoUsuario => ({
  id: 'u1',
  nome: 'Técnica Exemplo',
  email: 'Tecnica@Exemplo.org ',
  instituicaoId: 'cooperativa-exemplo',
  papel: 'intermediario',
  senhaCifrada: 'scrypt$sal$hash',
  ...extra,
});

describe('Email', () => {
  it('normaliza para minúsculas sem espaços', () => {
    expect(Email.criar(' Ana@Exemplo.ORG ').valor).toBe('ana@exemplo.org');
  });

  it.each(['', 'ana', 'ana@', '@exemplo.org', 'ana@exemplo'])('recusa %o', (e) => {
    expect(() => Email.criar(e)).toThrow(erro('EMAIL_INVALIDO'));
  });
});

describe('Usuario', () => {
  it('cria intermediário ativo com e-mail normalizado', () => {
    const u = Usuario.criar(dados());
    expect(u.email.valor).toBe('tecnica@exemplo.org');
    expect(u.ativo).toBe(true);
    expect(u.ehAdministrador()).toBe(false);
  });

  it('administrador da instituição', () => {
    expect(Usuario.criar(dados({ papel: 'administrador-da-instituicao' })).ehAdministrador()).toBe(
      true,
    );
  });

  it.each([
    [{ nome: ' ' }, 'NOME_INVALIDO'],
    [{ instituicaoId: '' }, 'INSTITUICAO_OBRIGATORIA'],
    [{ papel: 'dono' as never }, 'PAPEL_INVALIDO'],
    [{ senhaCifrada: '' }, 'SENHA_OBRIGATORIA'],
    [{ id: 'sistema' }, 'ID_RESERVADO'],
    [{ id: ' Agricultor ' }, 'ID_RESERVADO'],
  ])('recusa %o', (extra, codigo) => {
    expect(() => Usuario.criar(dados(extra))).toThrow(erro(codigo));
  });

  it('desativar impede o acesso; foto e restaurar são inversos', () => {
    const u = Usuario.criar(dados());
    u.desativar();
    expect(u.ativo).toBe(false);
    expect(Usuario.restaurar(u.foto()).foto()).toEqual(u.foto());
  });
});
