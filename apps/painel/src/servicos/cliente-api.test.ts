import { describe, expect, it, vi } from 'vitest';
import { criarClienteHttp, ErroDaApi } from './cliente-api';

const resposta = (status: number, corpo: unknown) =>
  ({ ok: status < 400, status, json: async () => corpo }) as Response;

const usuario = {
  id: 'u1',
  nome: 'Técnica',
  email: 'tecnica@exemplo.org',
  instituicaoId: 'coop',
  papel: 'intermediario',
};

const armazenamento = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  };
};

describe('cliente da API', () => {
  it('rejeita resposta fora do contrato em vez de mostrar dado errado', async () => {
    const buscar = vi.fn().mockResolvedValue(resposta(200, { itens: [{ id: 1 }] }));
    await expect(criarClienteHttp({ buscar }).listarFichas()).rejects.toThrow();
  });

  it('traduz erro do contrato em ErroDaApi com código', async () => {
    const buscar = vi
      .fn()
      .mockResolvedValue(
        resposta(404, { codigo: 'FICHA_NAO_ENCONTRADA', mensagem: 'Ficha não encontrada' }),
      );
    await expect(criarClienteHttp({ buscar }).buscarFicha('x')).rejects.toEqual(
      new ErroDaApi('FICHA_NAO_ENCONTRADA', 'Ficha não encontrada'),
    );
  });

  it('ENTRADA_INVALIDA leva os `campos` estruturados para o ErroDaApi', async () => {
    const campos = [{ campo: 'uf', motivo: 'Too big' }];
    const buscar = vi
      .fn()
      .mockResolvedValue(
        resposta(422, { codigo: 'ENTRADA_INVALIDA', mensagem: 'uf: Too big', campos }),
      );
    await expect(criarClienteHttp({ buscar }).buscarFicha('x')).rejects.toEqual(
      new ErroDaApi('ENTRADA_INVALIDA', 'uf: Too big', campos),
    );
  });

  it('entrar guarda o token e as próximas requisições o enviam', async () => {
    const guarda = armazenamento();
    const buscar = vi
      .fn()
      .mockResolvedValueOnce(
        resposta(201, { token: 'tok', expiraEm: '2026-12-01T00:00:00.000Z', usuario }),
      )
      .mockResolvedValueOnce(resposta(500, { codigo: 'X', mensagem: 'falhou' }));
    const api = criarClienteHttp({ buscar, armazenamento: guarda });
    expect(await api.entrar('tecnica@exemplo.org', 'senha')).toEqual(usuario);
    await api.atualizarDocumento('f 1', 'cpf', 'conferido').catch(() => {});
    expect(buscar).toHaveBeenLastCalledWith('/api/fichas/f%201/documentos/cpf', {
      method: 'PUT',
      body: JSON.stringify({ situacao: 'conferido' }),
      headers: { 'content-type': 'application/json', authorization: 'Bearer tok' },
    });
  });

  it('sessão inválida apaga o token; usuarioAtual devolve null sem sessão', async () => {
    const guarda = armazenamento();
    guarda.setItem('produdoc.sessao', 'vencido');
    const buscar = vi
      .fn()
      .mockResolvedValue(resposta(401, { codigo: 'SESSAO_INVALIDA', mensagem: 'Entre novamente' }));
    const api = criarClienteHttp({ buscar, armazenamento: guarda });
    expect(await api.usuarioAtual()).toBeNull();
    expect(guarda.m.size).toBe(0);
    expect(await api.usuarioAtual()).toBeNull();
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it('criarFicha envia o corpo do contrato e valida a ficha devolvida', async () => {
    const agora = '2026-11-28T12:00:00.000Z';
    const criada = {
      id: 'f1',
      nomeResponsavel: 'Ana',
      municipio: 'X',
      uf: 'MT',
      origem: 'painel',
      progresso: 0,
      proximoPasso: null,
      etapa: 'em-conferencia',
      instituicaoId: 'coop',
      intermediarioId: 'u1',
      atualizadaEm: agora,
      telefone: '5565999990001',
      cpfMascarado: null,
      documentos: [],
      dadosCadastrais: {},
      eventos: [],
      criadaEm: agora,
    };
    const buscar = vi.fn().mockResolvedValue(resposta(201, criada));
    const entrada = { nomeResponsavel: 'Ana', telefone: '65999990001', municipio: 'X', uf: 'MT' };
    expect(await criarClienteHttp({ buscar }).criarFicha(entrada)).toEqual(criada);
    expect(buscar).toHaveBeenCalledWith('/api/fichas', {
      method: 'POST',
      body: JSON.stringify(entrada),
      headers: { 'content-type': 'application/json' },
    });
  });

  it('criarFicha traduz erro do contrato em ErroDaApi', async () => {
    const buscar = vi
      .fn()
      .mockResolvedValue(
        resposta(409, { codigo: 'TELEFONE_JA_CADASTRADO', mensagem: 'Já existe ficha' }),
      );
    await expect(
      criarClienteHttp({ buscar }).criarFicha({
        nomeResponsavel: 'Ana',
        telefone: '65999990001',
        municipio: 'X',
        uf: 'MT',
      }),
    ).rejects.toEqual(new ErroDaApi('TELEFONE_JA_CADASTRADO', 'Já existe ficha'));
  });

  it('enviarBoasVindas envia o consentimento e devolve a data do envio', async () => {
    const buscar = vi
      .fn()
      .mockResolvedValue(resposta(200, { enviadaEm: '2026-11-28T12:00:00.000Z' }));
    const r = await criarClienteHttp({ buscar }).enviarBoasVindas('f 1', true);
    expect(r.enviadaEm).toBe('2026-11-28T12:00:00.000Z');
    expect(buscar).toHaveBeenCalledWith('/api/fichas/f%201/boas-vindas', {
      method: 'POST',
      body: JSON.stringify({ consentimentoConfirmado: true }),
      headers: { 'content-type': 'application/json' },
    });
  });

  it('sair apaga o token', async () => {
    const guarda = armazenamento();
    guarda.setItem('produdoc.sessao', 'tok');
    criarClienteHttp({ armazenamento: guarda }).sair();
    expect(guarda.m.size).toBe(0);
  });
});
