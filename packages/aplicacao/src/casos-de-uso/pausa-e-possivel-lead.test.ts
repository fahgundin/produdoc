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
import { AtenderMensagemWhatsApp } from './atender-mensagem-whatsapp';
import { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';

const telefone = '5565999990009';
const HISTORIA = 'bom dia eu tenho 12 hectares e quero um crédito para comprar vacas';

/** O técnico responde ao possível lead enquanto o bot ainda está lendo a história. */
const montar = async () => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  const relogio = new RelogioFixo();
  const extrator = new ExtratorFixo();
  extrator.extrair = async () => {
    const ficha = (await repositorio.buscarPorTelefone(telefone))!;
    ficha.responderAoAgricultor('Bom dia, sou o técnico', 'tec-1', relogio.agora());
    await repositorio.salvar(ficha);
    return { sugestoes: [], naoSabe: [] };
  };
  const caso = new AtenderMensagemWhatsApp(
    repositorio,
    mensageiro,
    new TranscritorFixo(HISTORIA),
    new RegistroDeTranscricoesEmMemoria(),
    new DescarteDeAudioEspiao(),
    new GeradorDeIdSequencial(),
    relogio,
    new RegistrarRelatoDoAgricultor(repositorio, extrator, relogio),
  );
  const dizer = (texto: string) => caso.executar({ tipo: 'texto', telefone, texto });
  return { dizer, mensageiro };
};

describe('técnico responde durante a interpretação (#124 e #125)', () => {
  it('história guardada antes do aceite: depois do SIM o bot não fala por cima', async () => {
    const m = await montar();
    await m.dizer(HISTORIA);
    const antes = m.mensageiro.enviadas.length;
    await m.dizer('sim');
    expect(m.mensageiro.enviadas).toHaveLength(antes);
  });

  it('história contada depois do aceite: o bot também se cala', async () => {
    const m = await montar();
    await m.dizer('oi');
    await m.dizer('sim');
    const antes = m.mensageiro.enviadas.length;
    await m.dizer(HISTORIA);
    expect(m.mensageiro.enviadas).toHaveLength(antes);
  });
});
