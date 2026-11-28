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

  describe('linha do tempo (#21)', () => {
    const TEL = '5565999990009';

    it('guarda a primeira mensagem e as boas-vindas na ficha nova', async () => {
      const { repositorio, caso } = montar();
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'oi' });
      const eventos = (await repositorio.buscarPorId('ficha-1'))?.eventos.slice(1);
      expect(eventos).toMatchObject([
        { tipo: 'mensagem-recebida', formato: 'texto', texto: 'oi', encaminhada: false },
        { tipo: 'mensagem-enviada', autor: 'sistema', automatica: true },
      ]);
    });

    it('guarda texto e transcrição recebidos, e a resposta automática, com a data', async () => {
      const { repositorio, caso } = montar('tenho o CAR');
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'oi' });
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'e agora?' });
      await caso.executar({ tipo: 'audio', telefone: TEL, referenciaDoAudio: 'midia-1' });
      const eventos = (await repositorio.buscarPorId('ficha-1'))?.eventos ?? [];
      const recebidas = eventos.filter((e) => e.tipo === 'mensagem-recebida');
      expect(recebidas.map((e) => [e.formato, e.texto, e.autor])).toEqual([
        ['texto', 'oi', 'agricultor'],
        ['texto', 'e agora?', 'agricultor'],
        ['transcricao', 'tenho o CAR', 'agricultor'],
      ]);
      expect(eventos.filter((e) => e.tipo === 'mensagem-enviada')).toHaveLength(3);
      expect(eventos.every((e) => e.em instanceof Date)).toBe(true);
    });

    it('pedido de ajuda deixa a ficha aguardando resposta; resposta do bot não encerra', async () => {
      const { repositorio, caso } = montar();
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'oi' });
      expect((await repositorio.buscarPorId('ficha-1'))?.aguardandoResposta).toBe(false);
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'socorro' });
      const ficha = await repositorio.buscarPorId('ficha-1');
      expect(ficha?.aguardandoResposta).toBe(true);
      expect(ficha?.eventos.at(-2)).toMatchObject({ tipo: 'mensagem-recebida', encaminhada: true });
      expect(ficha?.eventos.at(-1)).toMatchObject({ tipo: 'mensagem-enviada', automatica: true });
    });

    it('a mensagem recebida fica guardada mesmo se o envio da resposta falhar', async () => {
      const { repositorio, mensageiro, caso } = montar();
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'oi' });
      mensageiro.enviarTexto = () => Promise.reject(new Error('Meta fora do ar'));
      await expect(caso.executar({ tipo: 'texto', telefone: TEL, texto: 'ajuda' })).rejects.toThrow(
        'Meta fora do ar',
      );
      const ficha = await repositorio.buscarPorId('ficha-1');
      expect(ficha?.eventos.at(-1)).toMatchObject({ tipo: 'mensagem-recebida', texto: 'ajuda' });
      expect(ficha?.aguardandoResposta).toBe(true);
    });
  });
});
