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
      aguardandoResposta: false,
      atualizadaEm: agora,
      telefone: '5565999990001',
      cpfMascarado: null,
      checklist: { modeloId: null, itens: [], historico: [] },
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
      checklist: { modeloId: null, itens: [], historico: [] },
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

  it('listarFichas manda o filtro de pendência na consulta, e nada quando não há filtro', async () => {
    const buscar = vi.fn().mockImplementation(async () => resposta(200, { itens: [] }));
    const api = criarClienteHttp({ buscar });
    await api.listarFichas();
    await api.listarFichas({});
    await api.listarFichas({ pendencia: 'car & cia', situacaoDaPendencia: 'irregular' });
    expect(buscar.mock.calls.map(([url]) => url as string)).toEqual([
      '/api/fichas',
      '/api/fichas',
      '/api/fichas?pendencia=car+%26+cia&situacaoDaPendencia=irregular',
    ]);
  });

  describe('caixa de leads', () => {
    const chamada = (metodo: string, corpo?: unknown) => ({
      ...(metodo === 'GET' ? {} : { method: metodo }),
      ...(corpo ? { body: JSON.stringify(corpo) } : {}),
      headers: { 'content-type': 'application/json' },
    });
    const ficha = {
      id: 'f 1',
      nomeResponsavel: 'Ana Teste',
      municipio: 'Poconé',
      uf: 'MT',
      origem: 'whatsapp',
      progresso: 0,
      proximoPasso: null,
      etapa: 'em-conferencia',
      aguardandoResposta: false,
      instituicaoId: 'coop',
      intermediarioId: 'u1',
      atualizadaEm: '2026-11-28T12:00:00.000Z',
      telefone: '5565999990001',
      cpfMascarado: null,
      checklist: { modeloId: null, itens: [], historico: [] },
      dadosCadastrais: {},
      eventos: [],
      criadaEm: '2026-11-28T12:00:00.000Z',
    };

    it('lista leads e colegas validando as respostas', async () => {
      const buscar = vi
        .fn()
        .mockResolvedValueOnce(resposta(200, { diasParaAlerta: 3, itens: [] }))
        .mockResolvedValueOnce(resposta(200, { itens: [{ id: 'u1', nome: 'Técnica' }] }));
      const api = criarClienteHttp({ buscar });
      expect(await api.listarLeads()).toEqual({ diasParaAlerta: 3, itens: [] });
      expect(await api.listarColegas()).toEqual([{ id: 'u1', nome: 'Técnica' }]);
      expect(buscar).toHaveBeenNthCalledWith(1, '/api/leads', chamada('GET'));
      expect(buscar).toHaveBeenNthCalledWith(2, '/api/colegas', chamada('GET'));
    });

    it('rejeita lead fora do contrato', async () => {
      const buscar = vi
        .fn()
        .mockResolvedValue(resposta(200, { diasParaAlerta: 3, itens: [{ id: 'f1' }] }));
      await expect(criarClienteHttp({ buscar }).listarLeads()).rejects.toThrow();
    });

    it('assumir, descartar e atribuir chamam as rotas do contrato', async () => {
      const buscar = vi.fn().mockResolvedValue(resposta(200, ficha));
      const api = criarClienteHttp({ buscar });
      await api.assumirLead('f 1');
      await api.descartarLead('f 1', 'Contato repetido');
      await api.atribuirLead('f 1', 'u2');
      // Corpo vazio, mas presente: a API recusa POST com content-type JSON e sem corpo.
      expect(buscar).toHaveBeenNthCalledWith(1, '/api/leads/f%201/assumir', chamada('POST', {}));
      expect(buscar).toHaveBeenNthCalledWith(
        2,
        '/api/leads/f%201/descartar',
        chamada('POST', { motivo: 'Contato repetido' }),
      );
      expect(buscar).toHaveBeenNthCalledWith(
        3,
        '/api/leads/f%201/atribuicao',
        chamada('POST', { intermediarioId: 'u2' }),
      );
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
      checklist: { modeloId: null, itens: [], historico: [] },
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

  describe('exportação da ficha', () => {
    const anexo = (cabecalhos: Record<string, string>) =>
      new Response('conteudo ficticio', { status: 200, headers: cabecalhos });

    it('baixa com a sessão e devolve o arquivo com o nome que a API deu', async () => {
      const guarda = armazenamento();
      guarda.setItem('produdoc.sessao', 'tok');
      const buscar = vi.fn().mockResolvedValue(
        anexo({
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="ficha-cadastral-f1-2026-11-28.csv"',
        }),
      );
      const api = criarClienteHttp({ buscar, armazenamento: guarda });
      const arquivo = await api.exportarFicha('f 1', 'csv');
      expect(buscar).toHaveBeenCalledWith('/api/fichas/f%201/exportacao?formato=csv', {
        headers: { 'content-type': 'application/json', authorization: 'Bearer tok' },
      });
      expect(arquivo.nomeDoArquivo).toBe('ficha-cadastral-f1-2026-11-28.csv');
      expect(await arquivo.conteudo.text()).toBe('conteudo ficticio');
    });

    it('sem nome no cabeçalho, usa um nome sem dado pessoal', async () => {
      const buscar = vi.fn().mockResolvedValue(anexo({ 'content-type': 'application/pdf' }));
      const arquivo = await criarClienteHttp({ buscar }).exportarFicha('f1', 'pdf');
      expect(arquivo.nomeDoArquivo).toBe('ficha-cadastral.pdf');
    });

    it('rejeita resposta de outro tipo em vez de salvar um arquivo errado', async () => {
      const buscar = vi.fn().mockResolvedValue(anexo({ 'content-type': 'text/html' }));
      await expect(criarClienteHttp({ buscar }).exportarFicha('f1', 'pdf')).rejects.toThrow(
        'fora do contrato',
      );
    });

    it('traduz a recusa da API em ErroDaApi', async () => {
      const buscar = vi
        .fn()
        .mockResolvedValue(
          resposta(404, { codigo: 'FICHA_NAO_ENCONTRADA', mensagem: 'Ficha não encontrada' }),
        );
      await expect(criarClienteHttp({ buscar }).exportarFicha('x', 'pdf')).rejects.toEqual(
        new ErroDaApi('FICHA_NAO_ENCONTRADA', 'Ficha não encontrada'),
      );
    });
  });
});
