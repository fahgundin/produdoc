import { RelogioFixo } from '@produdoc/aplicacao/testes';
import { describe, expect, it } from 'vitest';
import { CifradorScrypt } from './cifrador-scrypt';
import { SessoesAssinadas } from './sessoes-assinadas';

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres';

describe('SessoesAssinadas', () => {
  it('valida o próprio token e recusa adulterado, de outro segredo ou vencido', async () => {
    const relogio = new RelogioFixo(new Date('2026-11-28T12:00:00Z'));
    const sessoes = new SessoesAssinadas(SEGREDO, relogio, 60_000);
    const { token, expiraEm } = await sessoes.emitir('u1');
    expect(expiraEm).toEqual(new Date('2026-11-28T12:01:00Z'));
    expect(await sessoes.validar(token)).toBe('u1');

    const [corpo, assinatura] = token.split('.');
    const outroCorpo = Buffer.from(JSON.stringify({ sub: 'admin', exp: 9e15 })).toString(
      'base64url',
    );
    expect(await sessoes.validar(`${outroCorpo}.${assinatura}`)).toBeUndefined();
    expect(await sessoes.validar(`${corpo}.x`)).toBeUndefined();
    expect(await sessoes.validar('lixo')).toBeUndefined();
    expect(await new SessoesAssinadas(`${SEGREDO}-outro`, relogio).validar(token)).toBeUndefined();

    relogio.instante = new Date('2026-11-28T12:02:00Z');
    expect(await sessoes.validar(token)).toBeUndefined();
  });

  it('recusa segredo curto', () => {
    expect(() => new SessoesAssinadas('curto', new RelogioFixo())).toThrow('32 caracteres');
  });
});

describe('CifradorScrypt', () => {
  it('confere a senha certa, recusa a errada e formato desconhecido; sal diferente a cada vez', async () => {
    const c = new CifradorScrypt();
    const a = await c.cifrar('demo-produdoc');
    const b = await c.cifrar('demo-produdoc');
    expect(a).toMatch(/^scrypt\$/);
    expect(a).not.toBe(b);
    expect(await c.conferir('demo-produdoc', a)).toBe(true);
    expect(await c.conferir('outra', a)).toBe(false);
    expect(await c.conferir('demo-produdoc', 'md5$abc')).toBe(false);
  });
});
