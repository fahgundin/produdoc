import { describe, expect, it } from 'vitest';
import {
  ExtratorFixo,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  PoliticaDeProvedorFixa,
  RelogioFixo,
  RegistroDeTranscricoesEmMemoria,
  RepositorioDeFichasEmMemoria,
  TranscritorComFalha,
  TranscritorFixo,
  ValidadorFixo,
} from '../testes/dubles';
import type { Transcritor } from '../portas/transcritor';
import { AtenderMensagemWhatsApp } from './atender-mensagem-whatsapp';
import { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';
import { ValidarCadastro } from './validar-cadastro';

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

    it('se o envio da resposta falhar, a mensagem fica guardada e o atendimento não estoura', async () => {
      const { repositorio, mensageiro, caso } = montar();
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'oi' });
      mensageiro.enviarTexto = () => Promise.reject(new Error('Evolution fora do ar'));
      const r = await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'ajuda' });
      expect(r).toEqual({
        acao: 'recebida-sem-resposta',
        fichaId: 'ficha-1',
        motivo: 'Evolution fora do ar',
      });
      const ficha = await repositorio.buscarPorId('ficha-1');
      expect(ficha?.eventos.at(-1)).toMatchObject({ tipo: 'mensagem-recebida', texto: 'ajuda' });
      expect(ficha?.aguardandoResposta).toBe(true);
    });

    it('falha no envio das boas-vindas também mantém a ficha e a primeira mensagem', async () => {
      const { repositorio, mensageiro, caso } = montar();
      mensageiro.enviarTexto = () => Promise.reject(new Error('Evolution fora do ar'));
      const r = await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'oi' });
      expect(r).toMatchObject({ acao: 'recebida-sem-resposta', fichaId: 'ficha-1' });
      expect((await repositorio.buscarPorId('ficha-1'))?.eventos.at(-1)).toMatchObject({
        tipo: 'mensagem-recebida',
      });
    });

    it('o WhatsApp repetindo a entrega (mesmo id) não duplica a mensagem nem responde de novo', async () => {
      const { repositorio, mensageiro, caso } = montar();
      const mensagem = { tipo: 'texto', id: 'wamid.1', telefone: TEL, texto: 'oi' } as const;
      expect((await caso.executar(mensagem)).acao).toBe('ficha-criada');
      expect(await caso.executar(mensagem)).toEqual({
        acao: 'ignorada',
        motivo: 'MENSAGEM_JA_PROCESSADA',
      });
      const eventos = (await repositorio.buscarPorId('ficha-1'))?.eventos ?? [];
      expect(eventos.filter((e) => e.tipo === 'mensagem-recebida')).toHaveLength(1);
      expect(mensageiro.enviadas).toHaveLength(1);
      await caso.executar({ ...mensagem, id: 'wamid.2' });
      expect(mensageiro.enviadas).toHaveLength(2);
    });

    it('o id da mensagem fica guardado no evento', async () => {
      const { repositorio, caso } = montar();
      await caso.executar({ tipo: 'texto', id: 'wamid.9', telefone: TEL, texto: 'oi' });
      expect((await repositorio.buscarPorId('ficha-1'))?.eventos[1]).toMatchObject({
        tipo: 'mensagem-recebida',
        idExterno: 'wamid.9',
      });
    });

    it('LGPD: CPF digitado pelo agricultor fica mascarado na linha do tempo', async () => {
      const { repositorio, caso } = montar();
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'oi' });
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'meu cpf é 529.982.247-25' });
      const ficha = await repositorio.buscarPorId('ficha-1');
      expect(JSON.stringify(ficha?.foto().eventos)).not.toContain('529.982.247-25');
      expect(
        ficha?.eventos.find((e) => e.tipo === 'mensagem-recebida' && e.texto.includes('***')),
      ).toBeDefined();
    });

    it('corrida: o que o painel grava durante o envio da resposta do bot não se perde', async () => {
      const { repositorio, mensageiro, caso } = montar();
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'oi' });
      mensageiro.enviarTexto = async () => {
        const f = await repositorio.buscarPorId('ficha-1');
        f?.responderAoAgricultor(
          'Resposta do técnico',
          'tec-coop',
          new Date('2026-11-30T12:00:00Z'),
        );
        if (f) await repositorio.salvar(f);
      };
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'e agora?' });
      const eventos = (await repositorio.buscarPorId('ficha-1'))?.eventos ?? [];
      expect(eventos.map((e) => e.tipo === 'mensagem-enviada' && e.texto)).toContain(
        'Resposta do técnico',
      );
      expect(eventos.filter((e) => e.tipo === 'mensagem-enviada')).toHaveLength(3);
    });
  });
});

describe('AtenderMensagemWhatsApp: validação do cadastro (#26)', () => {
  const completo = new ExtratorFixo({
    sugestoes: [
      { campo: 'areaHectares', valor: 10, confianca: 0.9, trecho: 'dez hectares' },
      { campo: 'tipoDePosse', valor: 'propria', confianca: 0.9, trecho: 'terra própria' },
      { campo: 'atividades', valor: ['horticultura'], confianca: 0.9, trecho: 'horta' },
    ],
    naoSabe: [],
  });

  const montarComValidacao = (extrator: ExtratorFixo, validador = new ValidadorFixo()) => {
    const repositorio = new RepositorioDeFichasEmMemoria();
    const relogio = new RelogioFixo();
    const caso = new AtenderMensagemWhatsApp(
      repositorio,
      new MensageiroEspiao(),
      new TranscritorFixo(),
      new RegistroDeTranscricoesEmMemoria(),
      new GeradorDeIdSequencial(),
      relogio,
      new RegistrarRelatoDoAgricultor(repositorio, extrator, relogio),
      new ValidarCadastro(repositorio, validador, new PoliticaDeProvedorFixa(), relogio),
    );
    return { repositorio, caso, validador };
  };

  it('com os campos mínimos no primeiro relato, a ficha vira novo-lead com o relatório', async () => {
    const { repositorio, caso } = montarComValidacao(completo);
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'tenho dez hectares' });
    const ficha = (await repositorio.buscarPorId('ficha-1'))!;
    expect(ficha.etapa).toBe('novo-lead');
    expect(ficha.validacao?.indicador).toBe('precisa-de-atencao');
  });

  it('sem os campos mínimos a ficha continua em coleta, sem chamar o validador', async () => {
    const { repositorio, caso, validador } = montarComValidacao(new ExtratorFixo());
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi de novo' });
    expect((await repositorio.buscarPorId('ficha-1'))!.etapa).toBe('em-coleta');
    expect(validador.entradas).toHaveLength(0);
  });

  it('falha inesperada da validação não derruba o atendimento', async () => {
    const repositorio = new RepositorioDeFichasEmMemoria();
    const relogio = new RelogioFixo();
    const explode = { executar: async () => Promise.reject(new Error('boom')) };
    const caso = new AtenderMensagemWhatsApp(
      repositorio,
      new MensageiroEspiao(),
      new TranscritorFixo(),
      new RegistroDeTranscricoesEmMemoria(),
      new GeradorDeIdSequencial(),
      relogio,
      new RegistrarRelatoDoAgricultor(repositorio, completo, relogio),
      explode as unknown as ValidarCadastro,
    );
    const r = await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
    expect(r.acao).toBe('ficha-criada');
  });

  it('pedido de ajuda não dispara a validação', async () => {
    const { caso, validador } = montarComValidacao(completo);
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
    validador.entradas.length = 0;
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'socorro' });
    expect(validador.entradas).toHaveLength(0);
  });
});
