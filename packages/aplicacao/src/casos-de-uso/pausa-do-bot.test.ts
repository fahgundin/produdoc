import { describe, expect, it } from 'vitest';
import { INSTANTE, novaFicha } from '../testes/cenario';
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
import { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';

const telefone = '5565999990009';
const horas = (n: number) => new Date(INSTANTE.getTime() + n * 3_600_000);

const montar = async ({ aceite = true } = {}) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  const relogio = new RelogioFixo(new Date(INSTANTE));
  const extrator = new ExtratorFixo();
  const transcricoes = new RegistroDeTranscricoesEmMemoria();
  const caso = new AtenderMensagemWhatsApp(
    repositorio,
    mensageiro,
    new TranscritorFixo('tenho 20 hectares'),
    transcricoes,
    new DescarteDeAudioEspiao(),
    new GeradorDeIdSequencial(),
    relogio,
    new RegistrarRelatoDoAgricultor(repositorio, extrator, relogio),
  );
  const ficha = novaFicha({ id: 'f1', telefone, origem: 'whatsapp' });
  ficha.marcarConsentimentoPedido(INSTANTE);
  if (aceite) {
    ficha.registrarConsentimento({ aceito: true, em: INSTANTE, versao: 't', canal: 'whatsapp' });
  }
  ficha.pedirConfirmacaoDosDados(['areaHectares'], INSTANTE);
  ficha.responderAoAgricultor('Bom dia, sou o técnico', 'tec-1', INSTANTE);
  await repositorio.salvar(ficha);
  const dizer = (texto: string, id?: string) =>
    caso.executar({ tipo: 'texto', telefone, texto, ...(id ? { id } : {}) });
  const lida = async () => (await repositorio.buscarPorId('f1'))!;
  return { caso, dizer, lida, repositorio, mensageiro, relogio, extrator, transcricoes };
};

describe('bot pausado enquanto o técnico conversa (#124)', () => {
  it('não responde nem lê campos: só guarda e destaca para o técnico', async () => {
    const m = await montar();
    expect((await m.dizer('tenho 20 hectares')).acao).toBe('encaminhado-para-humano');
    expect(m.mensageiro.enviadas).toEqual([]);
    expect(m.extrator.pedidos).toEqual([]);
    const ficha = await m.lida();
    expect(ficha.aguardandoResposta).toBe(true);
    expect(ficha.eventos.at(-1)).toMatchObject({ tipo: 'mensagem-recebida' });
    expect(ficha.devolutivaPendente).toEqual([]);
  });

  it('áudio é transcrito e guardado, sem resposta', async () => {
    const m = await montar();
    await m.caso.executar({ tipo: 'audio', telefone, referenciaDoAudio: 'a.ogg' });
    expect(await m.transcricoes.listarPorFicha('f1')).toHaveLength(1);
    expect(m.mensageiro.enviadas).toEqual([]);
  });

  it('foto é guardada para o técnico, sem pergunta', async () => {
    const m = await montar();
    await m.caso.executar({ tipo: 'arquivo', telefone, referencia: 'foto-1' });
    expect((await m.lida()).arquivosSemTipo).toEqual(['foto-1']);
    expect((await m.lida()).aguardandoResposta).toBe(true);
    expect(m.mensageiro.enviadas).toEqual([]);
  });

  it('entrega repetida continua sem resposta', async () => {
    const m = await montar();
    await m.dizer('oi', 'w1');
    expect((await m.dizer('oi', 'w1')).acao).toBe('ignorada');
    expect(m.mensageiro.enviadas).toEqual([]);
  });

  it('pedido para apagar os dados continua valendo', async () => {
    const m = await montar();
    expect((await m.dizer('apague meus dados')).acao).toBe('exclusao-solicitada');
    expect(m.mensageiro.enviadas).toHaveLength(1);
  });

  it('sem consentimento: não repete a pergunta, mas o SIM vale', async () => {
    const m = await montar({ aceite: false });
    await m.dizer('quem é?');
    expect(m.mensageiro.enviadas).toEqual([]);
    expect((await m.dizer('sim')).acao).toBe('consentimento-registrado');
  });

  it('volta depois de 24 horas sem mensagem do técnico', async () => {
    const m = await montar();
    m.relogio.instante = horas(23);
    await m.dizer('oi');
    expect(m.mensageiro.enviadas).toEqual([]);
    m.relogio.instante = horas(24);
    await m.dizer('oi');
    expect(m.mensageiro.enviadas).toHaveLength(1);
  });

  it('volta quando o técnico devolve ao bot, e pausa de novo se ele escrever', async () => {
    const m = await montar();
    const ficha = await m.lida();
    ficha.devolverAoBot(INSTANTE);
    expect(ficha.botPausado(INSTANTE)).toBe(false);
    await m.repositorio.salvar(ficha);
    await m.dizer('oi');
    expect(m.mensageiro.enviadas).toHaveLength(1);
    const outra = await m.lida();
    outra.responderAoAgricultor('voltei', 'tec-1', horas(1));
    expect(outra.botPausado(horas(2))).toBe(true);
  });
});
