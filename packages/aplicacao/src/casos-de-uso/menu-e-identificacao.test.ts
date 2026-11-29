import { CAMPOS_DA_COLETA } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { novaFicha } from '../testes/cenario';
import {
  DescarteDeAudioEspiao,
  ExtratorFixo,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RegistroDeTranscricoesEmMemoria,
  RepositorioDeFichasEmMemoria,
  TranscritorFixo,
} from '../testes/dubles';
import type { Intencao } from '../portas/classificador-de-intencao';
import { AtenderMensagemWhatsApp } from './atender-mensagem-whatsapp';
import { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';

const telefone = '5565999990009';
const agora = new Date('2026-11-28T12:00:00Z');

const montar = async (intencoes: Record<string, Intencao> = {}) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  const relogio = new RelogioFixo();
  const ficha = novaFicha({
    id: 'ficha-1',
    nomeResponsavel: 'Agricultor(a)',
    telefone,
    municipio: '',
    uf: 'MT',
    origem: 'whatsapp',
    agora,
  });
  ficha.marcarConsentimentoPedido(agora);
  ficha.registrarConsentimento({ aceito: true, em: agora, versao: 'teste', canal: 'whatsapp' });
  await repositorio.salvar(ficha);
  const caso = new AtenderMensagemWhatsApp(
    repositorio,
    mensageiro,
    new TranscritorFixo('dois'),
    new RegistroDeTranscricoesEmMemoria(),
    new DescarteDeAudioEspiao(),
    new GeradorDeIdSequencial(),
    relogio,
    new RegistrarRelatoDoAgricultor(repositorio, new ExtratorFixo(), relogio),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    { classificar: async (t) => intencoes[t] },
  );
  const falar = (texto: string) => caso.executar({ tipo: 'texto', telefone, texto });
  const ultima = () => mensageiro.enviadas.at(-1)?.texto ?? '';
  const ler = async () => (await repositorio.buscarPorId('ficha-1'))!;
  const identificar = async () => {
    await falar('José da Silva');
    await falar('529.982.247-25');
    await falar('sim');
  };
  /** Identificado e já com RG e residência: a próxima resposta é o menu. */
  const ateOMenu = async () => {
    await identificar();
    const f = await ler();
    // As perguntas sobre a família (#12) têm testes próprios: aqui elas já foram puladas.
    CAMPOS_DA_COLETA.forEach((c) => f.pularPergunta(c, agora));
    f.atualizarDocumento('identidade', 'enviado', agora);
    f.atualizarDocumento('comprovante-residencia', 'enviado', agora);
    await repositorio.salvar(f);
    await falar('e agora');
  };
  const salvar = (f: Parameters<typeof repositorio.salvar>[0]) => repositorio.salvar(f);
  return { caso, falar, ultima, ler, identificar, ateOMenu, salvar };
};

describe('identificação antes de chamar o técnico (#101)', () => {
  const pedido = 'quero fazer o meu CAF';

  it('pede nome e CPF primeiro e só então chama o técnico', async () => {
    const m = await montar({ [pedido]: 'fazer-caf' });
    expect((await m.falar(pedido)).acao).toBe('proximo-passo-enviado');
    expect(m.ultima()).toMatch(/fazer o CAF\. Antes de chamar um técnico.*nome completo/);
    expect((await m.ler()).aguardandoResposta).toBe(false);
    await m.falar('José da Silva');
    await m.falar('529.982.247-25');
    expect((await m.falar('sim')).acao).toBe('encaminhado-para-humano');
    expect(m.ultima()).toMatch(/Vou chamar um técnico/);
    expect((await m.ler()).aguardandoResposta).toBe(true);
  });

  it('depois de duas tentativas sem sucesso, chama o técnico assim mesmo', async () => {
    const m = await montar({ [pedido]: 'fazer-caf' });
    await m.falar(pedido);
    expect((await m.falar('Zé')).acao).toBe('proximo-passo-enviado');
    expect((await m.falar('Zé')).acao).toBe('encaminhado-para-humano');
    expect(m.ultima()).toMatch(/Vou chamar um técnico/);
  });

  it('pedido de ajuda chama uma pessoa na hora', async () => {
    const m = await montar();
    expect((await m.falar('ajuda')).acao).toBe('encaminhado-para-humano');
  });
});

describe('menu de CAF e CAR (#101)', () => {
  it('aparece depois dos dados iniciais, formatado', async () => {
    const m = await montar();
    await m.ateOMenu();
    expect(m.ultima()).toContain('Pronto, *José*! ✅');
    expect(m.ultima()).toContain('*1* - Consultar meu CAF\n*2* - Fazer meu CAF');
    expect(m.ultima()).toContain('*4* - Fazer meu CAR');
  });

  it.each([
    ['1', /saber do seu CAF/],
    ['2.', /fazer o CAF/],
    ['três', /saber do seu CAR/],
    ['Consultar meu CAF', /saber do seu CAF/],
    ['tirar o café', /fazer o CAF/],
  ])('entende "%s"', async (resposta, esperado) => {
    const m = await montar();
    await m.ateOMenu();
    expect((await m.falar(resposta)).acao).toBe('encaminhado-para-humano');
    expect(m.ultima()).toMatch(esperado);
  });

  it.each(['opção 4', 'quero fazer o CAR'])('"%s" entra no roteiro do CAR (#96)', async (r) => {
    const m = await montar();
    await m.ateOMenu();
    expect((await m.falar(r)).acao).toBe('proximo-passo-enviado');
    expect(m.ultima()).toMatch(/vamos ver o CAR.*município/s);
  });

  it('entende o número falado em áudio', async () => {
    const m = await montar();
    await m.ateOMenu();
    await m.caso.executar({ tipo: 'audio', telefone, referenciaDoAudio: 'a.ogg' });
    expect(m.ultima()).toMatch(/fazer o CAF/);
  });

  it.each(['9', 'CAF', 'não quero fazer o CAR', 'quero ver o CAF e fazer o CAR'])(
    '"%s" repete o menu',
    async (resposta) => {
      const m = await montar();
      await m.ateOMenu();
      await m.falar(resposta);
      expect(m.ultima()).toContain('*1* - Consultar meu CAF');
    },
  );

  it('frase livre vale pela intenção do classificador, e o menu não volta', async () => {
    const m = await montar({ 'meu cadastro ambiental, queria resolver': 'fazer-car' });
    await m.ateOMenu();
    await m.falar('meu cadastro ambiental, queria resolver');
    expect(m.ultima()).toMatch(/vamos ver o CAR/);
    await m.falar('tá bom então');
    expect(m.ultima()).not.toContain('*1* - Consultar');
  });
});

describe('confirmação com as palavras da pessoa', () => {
  const ateAPergunta = async () => {
    const m = await montar();
    await m.falar('José da Silva');
    await m.falar('529.982.247-25');
    return m;
  };

  it('"pode ser" confirma nome e CPF', async () => {
    const m = await ateAPergunta();
    await m.falar('Pode ser');
    expect((await m.ler()).precisaConfirmarIdentificacao).toBe(false);
  });

  it('"não, tá errado" pede de novo', async () => {
    const m = await ateAPergunta();
    await m.falar('não, tá errado');
    expect((await m.ler()).precisaInformarNome).toBe(true);
  });

  it('antes do consentimento, "pode ser" não vale como aceite', async () => {
    const m = await montar();
    const f = await m.ler();
    f.registrarConsentimento({ aceito: false, em: agora, versao: 't', canal: 'whatsapp' });
    await m.salvar(f);
    await m.falar('pode ser');
    expect((await m.ler()).consentiu).toBe(false);
  });
});
