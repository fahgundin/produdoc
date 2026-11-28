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

  it('sair apaga o token', async () => {
    const guarda = armazenamento();
    guarda.setItem('produdoc.sessao', 'tok');
    criarClienteHttp({ armazenamento: guarda }).sair();
    expect(guarda.m.size).toBe(0);
  });

  it('responderAoAgricultor faz POST em /fichas/:id/mensagens e valida a ficha devolvida', async () => {
    const ficha = {
      id: 'f 1',
      nomeResponsavel: 'Ana Teste',
      municipio: 'Poconé',
      uf: 'MT',
      origem: 'whatsapp',
      progresso: 0,
      proximoPasso: null,
      etapa: 'novo-lead',
      aguardandoResposta: false,
      instituicaoId: null,
      intermediarioId: null,
      atualizadaEm: '2026-11-28T12:00:00.000Z',
      telefone: '5565999990001',
      cpfMascarado: null,
      documentos: [],
      dadosCadastrais: {},
      eventos: [
        {
          tipo: 'mensagem-enviada',
          em: '2026-11-28T12:00:00.000Z',
          autor: 'tecnico',
          texto: 'Oi',
          automatica: false,
        },
      ],
      criadaEm: '2026-11-28T12:00:00.000Z',
    };
    const buscar = vi.fn().mockResolvedValue(resposta(201, ficha));
    const api = criarClienteHttp({ buscar });
    expect((await api.responderAoAgricultor('f 1', 'Oi')).eventos).toHaveLength(1);
    expect(buscar).toHaveBeenCalledWith('/api/fichas/f%201/mensagens', {
      method: 'POST',
      body: JSON.stringify({ texto: 'Oi' }),
      headers: { 'content-type': 'application/json' },
    });
  });

  describe('linha do tempo tolerante a variantes novas do contrato', () => {
    const fichaCom = (eventos: unknown[]) => ({
      id: 'f1',
      nomeResponsavel: 'Ana Teste',
      municipio: 'Poconé',
      uf: 'MT',
      origem: 'whatsapp',
      progresso: 0,
      proximoPasso: null,
      etapa: 'novo-lead',
      aguardandoResposta: false,
      instituicaoId: null,
      intermediarioId: null,
      atualizadaEm: '2026-11-28T12:00:00.000Z',
      telefone: '5565999990001',
      cpfMascarado: null,
      documentos: [],
      dadosCadastrais: {},
      eventos,
      criadaEm: '2026-11-28T12:00:00.000Z',
    });
    const criada = {
      tipo: 'ficha-criada',
      em: '2026-11-28T12:00:00.000Z',
      autor: 'sistema',
      origem: 'whatsapp',
    };

    it('ignora evento de tipo que o painel ainda não conhece, sem derrubar a ficha', async () => {
      const novo = {
        tipo: 'arquivo-recebido',
        em: '2026-11-28T12:00:00.000Z',
        autor: 'agricultor',
      };
      const buscar = vi.fn().mockResolvedValue(resposta(200, fichaCom([criada, novo])));
      const ficha = await criarClienteHttp({ buscar }).buscarFicha('f1');
      expect(ficha.eventos.map((e) => e.tipo)).toEqual(['ficha-criada']);
    });

    it('evento de tipo conhecido e malformado continua sendo erro de contrato', async () => {
      const ruim = { tipo: 'mensagem-recebida', em: 'ontem', autor: 'agricultor' };
      const buscar = vi.fn().mockResolvedValue(resposta(200, fichaCom([criada, ruim])));
      await expect(criarClienteHttp({ buscar }).buscarFicha('f1')).rejects.toThrow();
    });

    it('evento sem tipo também é erro de contrato', async () => {
      const buscar = vi.fn().mockResolvedValue(resposta(200, fichaCom([{ autor: 'x' }])));
      await expect(criarClienteHttp({ buscar }).buscarFicha('f1')).rejects.toThrow();
    });
  });
});
