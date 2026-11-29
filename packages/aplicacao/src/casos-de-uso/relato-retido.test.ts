import type { ResultadoDaExtracao } from '../portas/extrator-de-dados';
import { describe, expect, it } from 'vitest';
import {
  DescarteDeAudioEspiao,
  ExtratorFixo,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RegistroDeTranscricoesEmMemoria,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  TranscritorFixo,
} from '../testes/dubles';
import { ApagarRelatosRetidosVencidos } from './apagar-relatos-retidos';
import { AtenderMensagemWhatsApp } from './atender-mensagem-whatsapp';
import { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';

const telefone = '5565999990009';
const HISTORIA = 'bom dia eu tenho 12 hectares e quero um crédito para comprar vacas';

const montar = (ouvido = HISTORIA) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  const relogio = new RelogioFixo();
  const descarte = new DescarteDeAudioEspiao();
  const transcritor = new TranscritorFixo(ouvido);
  const extrator = new ExtratorFixo({
    sugestoes: [{ campo: 'areaHectares', valor: 12, confianca: 0.9, trecho: '12 hectares' }],
    naoSabe: [],
  } satisfies ResultadoDaExtracao);
  const caso = new AtenderMensagemWhatsApp(
    repositorio,
    mensageiro,
    transcritor,
    new RegistroDeTranscricoesEmMemoria(),
    descarte,
    new GeradorDeIdSequencial(),
    relogio,
    new RegistrarRelatoDoAgricultor(repositorio, extrator, relogio),
  );
  const dizer = (texto: string) => caso.executar({ tipo: 'texto', telefone, texto });
  const audio = (duracaoSegundos = 90) =>
    caso.executar({ tipo: 'audio', telefone, referenciaDoAudio: 'longo.ogg', duracaoSegundos });
  const resposta = () => mensageiro.enviadas.at(-1)!.texto;
  const lida = async () => (await repositorio.buscarPorTelefone(telefone))!;
  return { dizer, audio, resposta, lida, repositorio, relogio, descarte, extrator };
};

describe('história contada antes do consentimento (#120)', () => {
  it('áudio longo no primeiro contato: guarda só a referência, sem ouvir nem apagar', async () => {
    const m = montar();
    await m.audio();
    const ficha = await m.lida();
    expect(ficha.relatosRetidos).toEqual([
      expect.objectContaining({ tipo: 'audio', conteudo: 'longo.ogg' }),
    ]);
    expect(ficha.eventos.filter((e) => e.tipo === 'mensagem-recebida')).toEqual([]);
    expect(m.extrator.pedidos).toEqual([]);
    expect(m.descarte.descartados).toEqual([]);
  });

  it('no SIM, lê, anota como rascunho, põe na linha do tempo e apaga a retenção', async () => {
    const m = montar();
    await m.audio();
    await m.dizer('sim');
    const ficha = await m.lida();
    expect(ficha.dados.campo('areaHectares')?.valor).toBe(12);
    expect(ficha.relatosRetidos).toEqual([]);
    expect(ficha.eventos).toContainEqual(
      expect.objectContaining({ tipo: 'mensagem-recebida', formato: 'transcricao' }),
    );
    expect(m.resposta()).toMatch(/Anotei o que você contou\..*nome completo/);
  });

  it('texto longo depois da pergunta também é guardado, e a pergunta se repete', async () => {
    const m = montar();
    await m.dizer('oi');
    await m.dizer(HISTORIA);
    expect((await m.lida()).relatosRetidos).toHaveLength(1);
    expect(m.resposta()).toContain('Você aceita?');
  });

  it('mensagem curta não é guardada', async () => {
    const m = montar();
    await m.dizer('oi bom dia');
    expect((await m.lida()).relatosRetidos).toEqual([]);
  });

  it.each(['não', 'apague meus dados'])('"%s" apaga sem ler', async (fala) => {
    const m = montar();
    await m.dizer(HISTORIA);
    await m.dizer(fala);
    expect((await m.lida()).relatosRetidos).toEqual([]);
    expect(m.extrator.pedidos).toEqual([]);
  });

  it('se não der para entender o que ficou guardado, pede para contar de novo', async () => {
    const m = montar('');
    await m.audio();
    await m.dizer('sim');
    expect(m.resposta()).toMatch(/Não consegui entender o que você mandou antes/);
  });

  it('passado o prazo, a varredura apaga', async () => {
    const m = montar();
    await m.dizer(HISTORIA);
    const caso = new ApagarRelatosRetidosVencidos(m.repositorio, m.relogio);
    expect(await caso.executar()).toBe(0);
    m.relogio.instante = new Date(m.relogio.instante.getTime() + 8 * 86_400_000);
    expect(await caso.executar()).toBe(1);
    expect((await m.lida()).relatosRetidos).toEqual([]);
  });
});
