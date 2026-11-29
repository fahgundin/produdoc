// @vitest-environment jsdom
import type { FichaDetalheDto, FichaResumoDto } from '@produdoc/contratos';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { acoesFalsas } from '../servicos/acoes-falsas';
import { impedimentosFalsos } from '../servicos/impedimentos-falsos';
import { catalogoFalso } from '../servicos/catalogo-falso';
import { ErroDaApi, type ClienteApi } from '../servicos/cliente-api';

const AGORA = '2026-11-28T12:00:00.000Z';

const usuario = {
  id: 'tecnica-exemplo',
  nome: 'Técnica (demo)',
  email: 'tecnica@cooperativa-exemplo.org',
  instituicaoId: 'cooperativa-exemplo',
  papel: 'intermediario' as const,
};

const resumoDaCriada: FichaResumoDto = {
  id: 'nova-1',
  nomeResponsavel: 'Maria Souza',
  municipio: 'Cáceres',
  uf: 'MT',
  origem: 'painel',
  progresso: 0,
  proximoPasso: null,
  etapa: 'em-conferencia',
  instituicaoId: 'cooperativa-exemplo',
  intermediarioId: 'tecnica-exemplo',
  aguardandoResposta: false,
  atualizadaEm: AGORA,
};

const detalheDaCriada: FichaDetalheDto = {
  ...resumoDaCriada,
  telefone: '5565999990055',
  cpfMascarado: null,
  checklist: { modeloId: null, itens: [], historico: [] },
  dadosCadastrais: {},
  eventos: [],
  criadaEm: AGORA,
};

/** API falsa com fila em memória: criar a ficha a põe na fila, como a API real faz. */
const apiFalsa = (): ClienteApi => {
  const fila: FichaResumoDto[] = [];
  return {
    catalogo: catalogoFalso(),
    acoes: acoesFalsas(),
    impedimentos: impedimentosFalsos(),
    listarLeads: vi.fn(),
    assumirLead: vi.fn(),
    descartarLead: vi.fn(),
    atribuirLead: vi.fn(),
    listarColegas: vi.fn(),
    entrar: vi.fn().mockResolvedValue(usuario),
    usuarioAtual: vi.fn().mockResolvedValue(usuario),
    sair: vi.fn(),
    listarFichas: vi.fn().mockImplementation(async () => [...fila]),
    registrarDado: vi.fn(),
    confirmarDado: vi.fn(),
    marcarParaPerguntar: vi.fn(),
    ouvirAudio: vi.fn(),
    exportarFicha: vi.fn(),
    buscarFicha: vi.fn().mockResolvedValue(detalheDaCriada),
    atualizarDocumento: vi.fn(),
    responderAoAgricultor: vi.fn(),
    devolverAoBot: vi.fn(),
    criarFicha: vi.fn().mockImplementation(async () => {
      fila.push(resumoDaCriada);
      return detalheDaCriada;
    }),
    enviarBoasVindas: vi.fn().mockResolvedValue({ enviadaEm: AGORA }),
  };
};

afterEach(cleanup);

const preencher = (rotulo: string | RegExp, valor: string) =>
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

const abrirFormulario = async (api: ClienteApi) => {
  render(<App api={api} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Nova família' }));
};

const preencherMinimo = () => {
  preencher('Nome do responsável', 'Maria Souza');
  preencher(/Celular/, '(65) 99999-0055');
  preencher('Município', 'Cáceres');
};

const criar = () => fireEvent.click(screen.getByRole('button', { name: 'Criar ficha' }));

describe('Criar ficha manualmente', () => {
  it('envia só os campos mínimos do contrato (CPF opcional fica de fora) e a ficha aparece na fila com origem Painel', async () => {
    const api = apiFalsa();
    await abrirFormulario(api);
    expect(await screen.findByText('Nenhuma família na fila.')).toBeTruthy();
    preencherMinimo();
    criar();

    expect((await screen.findByRole('status')).textContent).toBe('Ficha de Maria Souza criada.');
    expect(api.criarFicha).toHaveBeenCalledWith({
      nomeResponsavel: 'Maria Souza',
      telefone: '(65) 99999-0055',
      municipio: 'Cáceres',
      uf: 'MT',
    });
    expect(api.enviarBoasVindas).not.toHaveBeenCalled();
    const linha = (await screen.findByText('Maria Souza', { selector: 'button' })).closest('tr')!;
    expect(linha.textContent).toContain('Painel');
    expect(screen.queryByRole('heading', { name: 'Nova família' })).toBeNull();
  });

  it('envia o CPF quando informado', async () => {
    const api = apiFalsa();
    await abrirFormulario(api);
    preencherMinimo();
    preencher(/CPF/, '529.982.247-25');
    criar();
    await waitFor(() =>
      expect(api.criarFicha).toHaveBeenCalledWith(
        expect.objectContaining({ cpf: '529.982.247-25' }),
      ),
    );
  });

  it('campos obrigatórios vazios mostram o erro no campo e não chamam a API', async () => {
    const api = apiFalsa();
    await abrirFormulario(api);
    criar();
    expect((await screen.findByText('Informe o nome com pelo menos 2 letras')).id).toBe(
      'erro-nomeResponsavel',
    );
    expect(screen.getByText('Informe o celular com DDD').id).toBe('erro-telefone');
    expect(screen.getByText('Informe o município').id).toBe('erro-municipio');
    expect(api.criarFicha).not.toHaveBeenCalled();
  });

  it.each([
    ['CPF_INVALIDO', 'CPF inválido', 'erro-cpf'],
    ['TELEFONE_INVALIDO', 'Telefone celular inválido', 'erro-telefone'],
    ['TELEFONE_JA_CADASTRADO', 'Já existe ficha para este telefone', 'erro-telefone'],
    ['NOME_INVALIDO', 'Nome do responsável é obrigatório', 'erro-nomeResponsavel'],
    ['UF_INVALIDA', 'UF deve ter duas letras', 'erro-uf'],
  ])('erro %s do contrato aparece no campo certo', async (codigo, mensagem, idDoErro) => {
    const api = apiFalsa();
    vi.mocked(api.criarFicha).mockRejectedValue(new ErroDaApi(codigo, mensagem));
    await abrirFormulario(api);
    preencherMinimo();
    criar();
    const erro = await screen.findByText(mensagem);
    expect(erro.id).toBe(idDoErro);
    expect(screen.getByRole('button', { name: 'Criar ficha' })).toBeTruthy();
    expect(api.enviarBoasVindas).not.toHaveBeenCalled();
  });

  it('ENTRADA_INVALIDA aponta cada campo de `campos`, com o texto do painel', async () => {
    const api = apiFalsa();
    vi.mocked(api.criarFicha).mockRejectedValue(
      new ErroDaApi('ENTRADA_INVALIDA', 'mensagem que não é lida', [
        { campo: 'uf', motivo: 'Too big' },
        { campo: 'nomeResponsavel', motivo: 'Too small' },
      ]),
    );
    await abrirFormulario(api);
    preencherMinimo();
    criar();
    expect((await screen.findByText('Informe a UF com duas letras')).id).toBe('erro-uf');
    expect(screen.getByText('Informe o nome com pelo menos 2 letras').id).toBe(
      'erro-nomeResponsavel',
    );
  });

  it('sem `campos` (API mais antiga), ENTRADA_INVALIDA ainda é lida da mensagem', async () => {
    const api = apiFalsa();
    vi.mocked(api.criarFicha).mockRejectedValue(
      new ErroDaApi('ENTRADA_INVALIDA', 'uf: Too big: expected string to have <=2 characters'),
    );
    await abrirFormulario(api);
    preencherMinimo();
    criar();
    expect((await screen.findByText('Informe a UF com duas letras')).id).toBe('erro-uf');
  });

  it('erro que não é de campo aparece como mensagem geral do formulário', async () => {
    const api = apiFalsa();
    vi.mocked(api.criarFicha).mockRejectedValue(new ErroDaApi('ERRO_INTERNO', 'Erro interno'));
    await abrirFormulario(api);
    preencherMinimo();
    criar();
    expect((await screen.findByRole('alert')).textContent).toBe('Erro interno');
  });

  it('sessão vencida ao criar volta para a tela de entrada', async () => {
    const api = apiFalsa();
    vi.mocked(api.criarFicha).mockRejectedValue(new ErroDaApi('SESSAO_INVALIDA', 'Entre'));
    await abrirFormulario(api);
    preencherMinimo();
    criar();
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeTruthy();
  });

  it('depois de uma tentativa com erro, marca aria-invalid e leva o foco ao primeiro campo inválido', async () => {
    const api = apiFalsa();
    await abrirFormulario(api);
    for (const rotulo of ['Nome do responsável', /Celular/, 'Município', 'UF']) {
      expect(screen.getByLabelText(rotulo).getAttribute('aria-required')).toBe('true');
    }
    expect(screen.getByLabelText(/CPF/).getAttribute('aria-required')).toBeNull();
    criar();
    const nome = await screen.findByLabelText('Nome do responsável');
    expect(nome.getAttribute('aria-invalid')).toBe('true');
    expect(nome.getAttribute('aria-describedby')).toBe('erro-nomeResponsavel');
    expect(document.activeElement).toBe(nome);
    expect(screen.getByLabelText(/CPF/).getAttribute('aria-invalid')).toBeNull();
  });

  it('erro de campo vindo da API também recebe o foco', async () => {
    const api = apiFalsa();
    vi.mocked(api.criarFicha).mockRejectedValue(new ErroDaApi('CPF_INVALIDO', 'CPF inválido'));
    await abrirFormulario(api);
    preencherMinimo();
    criar();
    await screen.findByText('CPF inválido');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(/CPF/)));
    expect(screen.getByLabelText(/CPF/).getAttribute('aria-invalid')).toBe('true');
  });

  it('cancelar fecha o formulário sem criar nada', async () => {
    const api = apiFalsa();
    await abrirFormulario(api);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByRole('button', { name: 'Nova família' })).toBeTruthy();
    expect(api.criarFicha).not.toHaveBeenCalled();
  });
});

describe('Boas-vindas pelo WhatsApp', () => {
  it('por padrão não convida e não pede consentimento', async () => {
    await abrirFormulario(apiFalsa());
    expect(
      (screen.getByLabelText(/Enviar mensagem de boas-vindas/) as HTMLInputElement).checked,
    ).toBe(false);
    expect(screen.queryByLabelText(/autorizou receber mensagens/)).toBeNull();
  });

  it('com consentimento confirmado, cria a ficha e envia as boas-vindas', async () => {
    const api = apiFalsa();
    await abrirFormulario(api);
    preencherMinimo();
    fireEvent.click(screen.getByLabelText(/Enviar mensagem de boas-vindas/));
    fireEvent.click(screen.getByLabelText(/autorizou receber mensagens/));
    criar();
    expect((await screen.findByRole('status')).textContent).toBe(
      'Ficha de Maria Souza criada. Boas-vindas enviadas pelo WhatsApp.',
    );
    expect(api.enviarBoasVindas).toHaveBeenCalledWith('nova-1', true);
  });

  it('sem confirmar o consentimento, nada é criado nem enviado', async () => {
    const api = apiFalsa();
    await abrirFormulario(api);
    preencherMinimo();
    fireEvent.click(screen.getByLabelText(/Enviar mensagem de boas-vindas/));
    criar();
    expect((await screen.findByText(/Confirme que a família autorizou/)).id).toBe(
      'erro-consentimento',
    );
    expect(api.criarFicha).not.toHaveBeenCalled();
    expect(api.enviarBoasVindas).not.toHaveBeenCalled();
  });

  it('desmarcar o convite desfaz o consentimento marcado antes', async () => {
    const api = apiFalsa();
    await abrirFormulario(api);
    preencherMinimo();
    const convite = screen.getByLabelText(/Enviar mensagem de boas-vindas/);
    fireEvent.click(convite);
    fireEvent.click(screen.getByLabelText(/autorizou receber mensagens/));
    fireEvent.click(convite);
    fireEvent.click(convite);
    expect((screen.getByLabelText(/autorizou receber mensagens/) as HTMLInputElement).checked).toBe(
      false,
    );
  });

  it('se o envio falha, a ficha continua criada e o aviso diz o que aconteceu', async () => {
    const api = apiFalsa();
    vi.mocked(api.enviarBoasVindas).mockRejectedValue(new Error('WhatsApp fora do ar'));
    await abrirFormulario(api);
    preencherMinimo();
    fireEvent.click(screen.getByLabelText(/Enviar mensagem de boas-vindas/));
    fireEvent.click(screen.getByLabelText(/autorizou receber mensagens/));
    criar();
    expect((await screen.findByRole('status')).textContent).toBe(
      'Ficha de Maria Souza criada. Não foi possível enviar as boas-vindas: WhatsApp fora do ar',
    );
    expect(await screen.findByText('Maria Souza', { selector: 'button' })).toBeTruthy();
  });

  it('se a falha foi só do envio, oferece tentar de novo; o reenvio avisa quando dá certo', async () => {
    const api = apiFalsa();
    vi.mocked(api.enviarBoasVindas).mockRejectedValueOnce(new Error('WhatsApp fora do ar'));
    await abrirFormulario(api);
    preencherMinimo();
    fireEvent.click(screen.getByLabelText(/Enviar mensagem de boas-vindas/));
    fireEvent.click(screen.getByLabelText(/autorizou receber mensagens/));
    criar();
    fireEvent.click(await screen.findByRole('button', { name: /enviar as boas-vindas de novo/ }));
    expect((await screen.findByRole('status')).textContent).toBe(
      'Boas-vindas enviadas a Maria Souza pelo WhatsApp.',
    );
    expect(api.enviarBoasVindas).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: /de novo/ })).toBeNull();
  });

  it('reenvio que falha de novo mantém a opção; se já tinham sido enviadas, encerra o aviso', async () => {
    const api = apiFalsa();
    vi.mocked(api.enviarBoasVindas)
      .mockRejectedValueOnce(new Error('fora do ar'))
      .mockRejectedValueOnce(new Error('ainda fora do ar'))
      .mockRejectedValueOnce(new ErroDaApi('BOAS_VINDAS_JA_ENVIADAS', 'Já enviadas'));
    await abrirFormulario(api);
    preencherMinimo();
    fireEvent.click(screen.getByLabelText(/Enviar mensagem de boas-vindas/));
    fireEvent.click(screen.getByLabelText(/autorizou receber mensagens/));
    criar();
    fireEvent.click(await screen.findByRole('button', { name: /de novo/ }));
    expect((await screen.findByRole('status')).textContent).toContain('ainda fora do ar');
    fireEvent.click(screen.getByRole('button', { name: /de novo/ }));
    expect((await screen.findByRole('status')).textContent).toBe(
      'As boas-vindas a Maria Souza já tinham sido enviadas.',
    );
    expect(screen.queryByRole('button', { name: /de novo/ })).toBeNull();
  });

  it('sessão vencida entre criar e convidar avisa que o convite não saiu e mantém o reenvio após entrar de novo', async () => {
    const api = apiFalsa();
    vi.mocked(api.enviarBoasVindas).mockRejectedValueOnce(
      new ErroDaApi('SESSAO_INVALIDA', 'Entre'),
    );
    await abrirFormulario(api);
    preencherMinimo();
    fireEvent.click(screen.getByLabelText(/Enviar mensagem de boas-vindas/));
    fireEvent.click(screen.getByLabelText(/autorizou receber mensagens/));
    criar();
    const aviso = await screen.findByRole('status');
    expect(aviso.textContent).toContain('Sua sessão terminou');
    expect(aviso.textContent).toContain(
      'A ficha de Maria Souza foi criada, mas o convite ao WhatsApp não foi enviado.',
    );
    // Entra de novo (mesmo usuário): o convite pendente continua à espera.
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: usuario.email } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'demo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        'A ficha de Maria Souza foi criada, mas o convite ao WhatsApp não foi enviado.',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: /de novo/ }));
    expect((await screen.findByRole('status')).textContent).toBe(
      'Boas-vindas enviadas a Maria Souza pelo WhatsApp.',
    );
    expect(api.enviarBoasVindas).toHaveBeenLastCalledWith('nova-1', true);
  });
});
