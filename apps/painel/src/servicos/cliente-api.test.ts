import { describe, expect, it, vi } from 'vitest';
import { criarClienteHttp } from './cliente-api';

const resposta = (status: number, corpo: unknown) =>
  ({ ok: status < 400, status, json: async () => corpo }) as Response;

describe('cliente da API', () => {
  it('rejeita resposta fora do contrato em vez de mostrar dado errado', async () => {
    const buscar = vi.fn().mockResolvedValue(resposta(200, { itens: [{ id: 1 }] }));
    await expect(criarClienteHttp('/api', buscar).listarFichas()).rejects.toThrow();
  });

  it('traduz erro do contrato em mensagem', async () => {
    const buscar = vi
      .fn()
      .mockResolvedValue(
        resposta(404, { codigo: 'FICHA_NAO_ENCONTRADA', mensagem: 'Ficha não encontrada' }),
      );
    await expect(criarClienteHttp('/api', buscar).buscarFicha('x')).rejects.toThrow(
      'Ficha não encontrada',
    );
  });

  it('envia PUT com a situação e só inclui observação quando houver', async () => {
    const buscar = vi.fn().mockResolvedValue(resposta(500, { codigo: 'X', mensagem: 'falhou' }));
    await criarClienteHttp('/api', buscar)
      .atualizarDocumento('f 1', 'cpf', 'conferido')
      .catch(() => {});
    expect(buscar).toHaveBeenCalledWith('/api/fichas/f%201/documentos/cpf', {
      method: 'PUT',
      body: JSON.stringify({ situacao: 'conferido' }),
      headers: { 'content-type': 'application/json' },
    });
  });
});
