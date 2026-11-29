import { FichaFamilia } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { podeVerFicha, type Ator } from '../acesso';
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
import { AtenderMensagemWhatsApp } from './atender-mensagem-whatsapp';
import { ListarFichas } from './consultar-fichas';
import { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';

const telefone = '5565999990009';
const HISTORIA = 'bom dia eu tenho 12 hectares e quero um crédito para comprar vacas';
const ator: Ator = { usuarioId: 'u', instituicaoId: 'empaer', papel: 'intermediario' };

const montar = (ouvido = HISTORIA) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const relogio = new RelogioFixo();
  const transcritor = new TranscritorFixo(ouvido);
  const caso = new AtenderMensagemWhatsApp(
    repositorio,
    new MensageiroEspiao(),
    transcritor,
    new RegistroDeTranscricoesEmMemoria(),
    new DescarteDeAudioEspiao(),
    new GeradorDeIdSequencial(),
    relogio,
    new RegistrarRelatoDoAgricultor(
      repositorio,
      new ExtratorFixo({ sugestoes: [], naoSabe: [] }),
      relogio,
    ),
  );
  const dizer = (texto: string) => caso.executar({ tipo: 'texto', telefone, texto });
  const audio = (duracaoSegundos = 90) =>
    caso.executar({ tipo: 'audio', telefone, referenciaDoAudio: 'longo.ogg', duracaoSegundos });
  const lida = async () => (await repositorio.buscarPorTelefone(telefone))!;
  /** Fotografa a ficha no momento em que a transcrição começa. */
  const aoTranscrever: { visivel: boolean; possivel: boolean; interpretando: boolean }[] = [];
  const transcrever = transcritor.transcrever.bind(transcritor);
  transcritor.transcrever = async () => {
    const f = await lida();
    aoTranscrever.push({
      visivel: podeVerFicha(ator, f),
      possivel: f.possivelLead,
      interpretando: f.interpretandoHistoria,
    });
    return transcrever();
  };
  return { dizer, audio, lida, repositorio, transcritor, aoTranscrever };
};

const marcada = { visivel: true, possivel: true, interpretando: true };

describe('possível lead enquanto a história é interpretada (#125)', () => {
  it('antes do SIM nada aparece', async () => {
    const m = montar();
    await m.audio();
    const ficha = await m.lida();
    expect(podeVerFicha(ator, ficha)).toBe(false);
    expect(ficha.possivelLead).toBe(false);
    expect(ficha.interpretandoHistoria).toBe(false);
  });

  it('no SIM com mensagem retida, aparece antes de a transcrição começar', async () => {
    const m = montar();
    await m.audio();
    await m.dizer('sim');
    expect(m.aoTranscrever).toEqual([marcada]);
    const ficha = await m.lida();
    expect(ficha.interpretandoHistoria).toBe(false);
    expect(ficha.possivelLead).toBe(true);
    expect(podeVerFicha(ator, ficha)).toBe(true);
  });

  it('leitura sem sucesso também tira o selo de interpretando', async () => {
    const m = montar('');
    await m.audio();
    await m.dizer('sim');
    const ficha = await m.lida();
    expect(ficha.interpretandoHistoria).toBe(false);
    expect(ficha.possivelLead).toBe(true);
  });

  it('SIM sem nada retido não marca', async () => {
    const m = montar();
    await m.dizer('oi');
    await m.dizer('sim');
    const ficha = await m.lida();
    expect(ficha.possivelLead).toBe(false);
    expect(podeVerFicha(ator, ficha)).toBe(false);
  });

  it('áudio longo depois do consentimento marca antes de transcrever', async () => {
    const m = montar();
    await m.dizer('oi');
    await m.dizer('sim');
    await m.audio();
    expect(m.aoTranscrever).toEqual([marcada]);
    expect((await m.lida()).interpretandoHistoria).toBe(false);
    expect((await m.lida()).possivelLead).toBe(true);
  });

  it('texto longo depois do consentimento marca', async () => {
    const m = montar();
    await m.dizer('oi');
    await m.dizer('sim');
    await m.dizer(HISTORIA);
    const ficha = await m.lida();
    expect(ficha.possivelLead).toBe(true);
    expect(ficha.interpretandoHistoria).toBe(false);
  });

  it('áudio curto ou texto curto não marca', async () => {
    const m = montar('sim');
    await m.dizer('oi');
    await m.dizer('sim');
    await m.audio(3);
    await m.dizer('tudo bem');
    expect((await m.lida()).possivelLead).toBe(false);
  });

  it('se o atendimento falhar no meio, o selo de interpretando não fica preso', async () => {
    const m = montar();
    await m.dizer('oi');
    await m.dizer('sim');
    const buscar = m.repositorio.buscarPorTelefone.bind(m.repositorio);
    let falhou = false;
    m.transcritor.transcrever = async () => {
      m.repositorio.buscarPorTelefone = async (t) => {
        if (falhou) return buscar(t);
        falhou = true;
        throw new Error('disco cheio');
      };
      return { texto: HISTORIA, confianca: 1 };
    };
    await expect(m.audio()).rejects.toThrow('disco cheio');
    expect((await m.lida()).interpretandoHistoria).toBe(false);
  });

  it('respondida por uma pessoa, deixa de ser possível lead e continua visível', async () => {
    const m = montar();
    await m.audio();
    await m.dizer('sim');
    const ficha = await m.lida();
    ficha.responderAoAgricultor('Olá', 'u', new Date());
    expect(ficha.possivelLead).toBe(false);
    expect(podeVerFicha(ator, ficha)).toBe(true);
  });

  it('a que está sendo interpretada vem no topo da fila', async () => {
    const m = montar();
    await m.dizer('oi');
    await m.dizer('sim');
    await m.dizer('preciso de ajuda');
    const outra = await m.lida();
    const nova = FichaFamilia.restaurar({
      ...outra.foto(),
      id: 'interpretando',
      telefone: '5565999990010',
      eventos: [],
      historia: { interpretando: true },
    });
    await m.repositorio.salvar(nova);
    const fila = await new ListarFichas(m.repositorio).executar(ator);
    expect(fila.map((f) => f.id)).toEqual(['interpretando', outra.id]);
  });
});
