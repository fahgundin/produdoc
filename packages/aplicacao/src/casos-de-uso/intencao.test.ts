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

const montar = async (
  resposta: Intencao | undefined | Error,
  { aceite = true, transcricao = 'oi' } = {},
) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  const relogio = new RelogioFixo();
  const ouvidas: string[] = [];
  const ficha = novaFicha({
    id: 'ficha-1',
    nomeResponsavel: 'Zé Exemplo',
    telefone,
    municipio: '',
    uf: 'MT',
    origem: 'whatsapp',
    agora,
  });
  ficha.marcarConsentimentoPedido(agora);
  if (aceite) {
    ficha.registrarConsentimento({ aceito: true, em: agora, versao: 'teste', canal: 'whatsapp' });
  }
  // Já identificada por um técnico: a intenção chama a pessoa direto.
  ficha.atualizarDocumento('cpf', 'conferido', agora);
  await repositorio.salvar(ficha);
  const caso = new AtenderMensagemWhatsApp(
    repositorio,
    mensageiro,
    new TranscritorFixo(transcricao),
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
    {
      classificar: async (texto) => {
        ouvidas.push(texto);
        if (resposta instanceof Error) throw resposta;
        return resposta;
      },
    },
  );
  const falar = (texto: string) => caso.executar({ tipo: 'texto', telefone, texto });
  const ultima = () => mensageiro.enviadas.at(-1)?.texto;
  const destacada = async () => (await repositorio.buscarPorId('ficha-1'))!.aguardandoResposta;
  return { caso, falar, ultima, destacada, ouvidas, repositorio };
};

describe('AtenderMensagemWhatsApp: intenção (#101)', () => {
  it('encerra a devolutiva pendente, para um SIM depois não confirmar sem querer', async () => {
    const m = await montar('fazer-caf');
    const ficha = (await m.repositorio.buscarPorId('ficha-1'))!;
    ficha.registrarDado('areaHectares', 20, 'texto', agora);
    ficha.pedirConfirmacaoDosDados(['areaHectares'], agora);
    await m.repositorio.salvar(ficha);
    await m.falar('quero fazer o CAF');
    expect((await m.repositorio.buscarPorId('ficha-1'))!.devolutivaPendente).toEqual([]);
  });

  it.each([
    ['fazer-caf', 'quero tirar o meu café', /quer fazer o CAF/],
    ['consultar-caf', 'meu CAF será que venceu', /saber do seu CAF/],
    ['consultar-car', 'queria saber do meu carro', /saber do seu CAR/],
  ] as const)('%s: responde com texto curado e chama o técnico', async (intencao, fala, texto) => {
    const m = await montar(intencao);
    expect((await m.falar(fala)).acao).toBe('encaminhado-para-humano');
    expect(m.ultima()).toMatch(texto);
    expect(m.ultima()).toMatch(/chamar um técnico.*Se não for isso/);
    expect(await m.destacada()).toBe(true);
  });

  it('por áudio, classifica a transcrição', async () => {
    const m = await montar('consultar-car', { transcricao: 'quero ver o CAR' });
    await m.caso.executar({ tipo: 'audio', telefone, referenciaDoAudio: 'a.ogg' });
    expect(m.ouvidas).toEqual(['quero ver o CAR']);
    expect(m.ultima()).toMatch(/saber do seu CAR/);
  });

  it('fazer-car: entra no roteiro do CAR em vez de chamar o técnico (#96)', async () => {
    const m = await montar('fazer-car');
    expect((await m.falar('preciso fazer o cadastro ambiental')).acao).toBe(
      'proximo-passo-enviado',
    );
    expect(m.ultima()).toMatch(/nome|município|propriedade|chama/i);
    expect(await m.destacada()).toBe(false);
  });

  it('pedido de ajuda dito de outro jeito vai para uma pessoa', async () => {
    const m = await montar('ajuda');
    expect((await m.falar('tô perdido demais aqui')).acao).toBe('encaminhado-para-humano');
    expect(m.ultima()).toMatch(/chamar uma pessoa/);
  });

  it('CAF ou CAR sem a fala citar o assunto não vale', async () => {
    const m = await montar('consultar-caf');
    expect((await m.falar('quanto tá o preço da vaca hoje')).acao).toBe('proximo-passo-enviado');
    expect(await m.destacada()).toBe(false);
  });

  it.each([
    ['sem intenção', undefined],
    ['modelo com falha', new Error('fora do ar')],
  ])('%s: segue como antes', async (_caso, resposta) => {
    const m = await montar(resposta);
    expect((await m.falar('quero fazer o CAF')).acao).toBe('proximo-passo-enviado');
  });

  it('resposta curta não vai ao modelo', async () => {
    const m = await montar('ajuda');
    await m.falar('sim');
    expect(m.ouvidas).toEqual([]);
  });

  it('antes do consentimento nada vai ao modelo', async () => {
    const m = await montar('fazer-caf', { aceite: false });
    await m.falar('quero tirar o meu CAF');
    expect(m.ouvidas).toEqual([]);
  });
});
