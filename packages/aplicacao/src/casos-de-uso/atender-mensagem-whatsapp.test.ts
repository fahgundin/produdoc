import { describe, expect, it } from 'vitest';
import {
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  TranscritorFixo,
} from '../testes/dubles';
import { AtenderMensagemWhatsApp } from './atender-mensagem-whatsapp';

const montar = (transcricao = 'oi') => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  const caso = new AtenderMensagemWhatsApp(
    repositorio,
    mensageiro,
    new TranscritorFixo(transcricao),
    new GeradorDeIdSequencial(),
    new RelogioFixo(),
  );
  return { repositorio, mensageiro, caso };
};

describe('AtenderMensagemWhatsApp', () => {
  it('número desconhecido: cria ficha rascunho de origem whatsapp e dá boas-vindas', async () => {
    const { repositorio, mensageiro, caso } = montar();
    const r = await caso.executar({
      tipo: 'texto',
      telefone: '5565999990009',
      nomePerfil: 'Zé',
      texto: 'oi',
    });
    expect(r).toEqual({ acao: 'ficha-criada', fichaId: 'ficha-1' });
    const ficha = await repositorio.buscarPorId('ficha-1');
    expect(ficha?.origem).toBe('whatsapp');
    expect(ficha?.nomeResponsavel).toBe('Zé');
    expect(mensageiro.enviadas[0]?.texto).toMatch(/^Olá!.*próximo passo é o CPF/);
  });

  it('número conhecido: responde só o próximo passo', async () => {
    const { mensageiro, caso } = montar();
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
    const r = await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'e agora?' });
    expect(r.acao).toBe('proximo-passo-enviado');
    expect(mensageiro.enviadas).toHaveLength(2);
  });

  it('pedido de ajuda vai para uma pessoa, inclusive por áudio', async () => {
    const { caso } = montar('eu não entendi nada');
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
    const r = await caso.executar({
      tipo: 'audio',
      telefone: '5565999990009',
      referenciaDoAudio: 'midia-1',
    });
    expect(r).toMatchObject({ acao: 'encaminhado-para-humano', texto: 'eu não entendi nada' });
  });

  it('ignora remetente com telefone inválido', async () => {
    const { mensageiro, caso } = montar();
    expect(await caso.executar({ tipo: 'texto', telefone: '123', texto: 'oi' })).toEqual({
      acao: 'ignorada',
      motivo: 'TELEFONE_INVALIDO',
    });
    expect(mensageiro.enviadas).toHaveLength(0);
  });
});
