import { describe, expect, it, vi } from 'vitest';
import { ehLoopback, guardaLoopback } from './guarda-loopback';

const resposta = () => ({
  statusCode: 200,
  cabecalhos: {} as Record<string, string>,
  corpo: '',
  setHeader(nome: string, valor: string) {
    this.cabecalhos[nome] = valor;
  },
  end(corpo: string) {
    this.corpo = corpo;
  },
});

describe('guardaLoopback', () => {
  it.each(['127.0.0.1', '::1', '::ffff:127.0.0.1'])('deixa passar %s', (endereco) => {
    const seguir = vi.fn();
    const res = resposta();
    guardaLoopback({ socket: { remoteAddress: endereco } }, res, seguir);
    expect(seguir).toHaveBeenCalledOnce();
    expect(res.statusCode).toBe(200);
  });

  it.each(['192.168.0.9', '10.0.0.7', '::ffff:192.168.0.9', undefined])(
    'recusa %s com 403 DEBUG_RESTRITO',
    (endereco) => {
      const seguir = vi.fn();
      const res = resposta();
      guardaLoopback({ socket: { remoteAddress: endereco } }, res, seguir);
      expect(seguir).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(403);
      expect(JSON.parse(res.corpo)).toMatchObject({ codigo: 'DEBUG_RESTRITO' });
      expect(ehLoopback(endereco)).toBe(false);
    },
  );
});
