import { describe, expect, it } from 'vitest';
import {
  ExtratorFixo,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RegistroDeTranscricoesEmMemoria,
  RepositorioDeFichasEmMemoria,
  TranscritorComFalha,
  TranscritorFixo,
} from '../testes/dubles';
import type { Transcritor } from '../portas/transcritor';
import { AtenderMensagemWhatsApp } from './atender-mensagem-whatsapp';
import { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';

const montar = (
  transcricao = 'oi',
  extrator = new ExtratorFixo(),
  transcritor: Transcritor = new TranscritorFixo(transcricao),
) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  const transcricoes = new RegistroDeTranscricoesEmMemoria();
  const relogio = new RelogioFixo();
  const caso = new AtenderMensagemWhatsApp(
    repositorio,
    mensageiro,
    transcritor,
    transcricoes,
    new GeradorDeIdSequencial(),
    relogio,
    new RegistrarRelatoDoAgricultor(repositorio, extrator, relogio),
  );
  return { repositorio, mensageiro, transcricoes, caso, extrator };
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

  const audio = { tipo: 'audio', telefone: '5565999990009', referenciaDoAudio: 'a.ogg' } as const;

  it('guarda a transcrição e a confiança na ficha de quem falou', async () => {
    const { transcricoes, caso } = montar('tenho vinte hectares');
    await caso.executar(audio);
    expect(await transcricoes.listarPorFicha('ficha-1')).toEqual([
      {
        fichaId: 'ficha-1',
        referenciaDoAudio: 'a.ogg',
        texto: 'tenho vinte hectares',
        confianca: 0.9,
        em: new Date('2026-11-28T12:00:00Z'),
      },
    ]);
  });

  it.each([
    ['o serviço falha', new TranscritorComFalha()],
    ['não se entende nada', new TranscritorFixo('  ')],
  ])('quando %s, pede para repetir ou escrever', async (_caso, transcritor) => {
    const { mensageiro, transcricoes, caso } = montar('', undefined, transcritor);
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
    const r = await caso.executar(audio);
    expect(r).toEqual({ acao: 'audio-nao-entendido', fichaId: 'ficha-1' });
    expect(mensageiro.enviadas[1]?.texto).toMatch(/clareza.*menos barulho.*mensagem de texto/);
    expect(await transcricoes.listarPorFicha('ficha-1')).toEqual([]);
  });

  it('número novo com falha na transcrição ainda ganha ficha e é avisado', async () => {
    const { mensageiro, caso } = montar('', undefined, new TranscritorComFalha());
    expect((await caso.executar(audio)).acao).toBe('ficha-criada');
    expect(mensageiro.enviadas[0]?.texto).toMatch(/^Olá!.*clareza.*mensagem de texto/);
  });

  describe('relato do agricultor (extração de dados)', () => {
    const area = () =>
      new ExtratorFixo({
        sugestoes: [{ campo: 'areaHectares', valor: 10, confianca: 0.9, trecho: 'dez hectares' }],
        naoSabe: [],
      });

    it('áudio transcrito vira dado em rascunho com origem audio', async () => {
      const { repositorio, caso } = montar('tenho dez hectares', area());
      await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
      await caso.executar({
        tipo: 'audio',
        telefone: '5565999990009',
        referenciaDoAudio: 'midia-1',
      });
      const ficha = await repositorio.buscarPorId('ficha-1');
      expect(ficha?.dados.campo('areaHectares')).toMatchObject({
        valor: 10,
        origem: 'audio',
        confirmacao: 'rascunho',
      });
    });

    it('texto vira dado com origem texto, e a resposta continua sendo só o próximo passo', async () => {
      const { repositorio, mensageiro, caso } = montar('oi', area());
      await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
      await caso.executar({
        tipo: 'texto',
        telefone: '5565999990009',
        texto: 'tenho dez hectares',
      });
      const ficha = await repositorio.buscarPorId('ficha-1');
      expect(ficha?.dados.campo('areaHectares')?.origem).toBe('texto');
      expect(mensageiro.enviadas[1]?.texto).toMatch(/próximo passo é o CPF/);
    });

    it('a primeira mensagem de um número novo também é lida', async () => {
      const { repositorio, caso } = montar('oi', area());
      await caso.executar({
        tipo: 'texto',
        telefone: '5565999990009',
        texto: 'tenho dez hectares',
      });
      const ficha = await repositorio.buscarPorId('ficha-1');
      expect(ficha?.dados.campo('areaHectares')?.valor).toBe(10);
    });

    it('pedido de ajuda não passa pelo extrator', async () => {
      const { caso, extrator } = montar('oi', area());
      await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
      const antes = extrator.pedidos.length;
      await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'socorro, medo' });
      expect(extrator.pedidos).toHaveLength(antes);
    });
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
