import { catalogoComSeed, novaFicha } from '../testes/cenario';
import { MontadorDeChecklist } from '../montador-de-checklist';
import { describe, expect, it, vi } from 'vitest';
import { Cpf, FichaFamilia } from '@produdoc/dominio';
import {
  DescarteDeAudioEspiao,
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
import type { ArquivoRecebido } from '../portas/armazem-de-midia';
import type { Transcritor } from '../portas/transcritor';
import { AtenderMensagemWhatsApp } from './atender-mensagem-whatsapp';
import { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';
import { ValidarCadastro } from './validar-cadastro';

const montar = async (
  transcricao = 'oi',
  extrator = new ExtratorFixo(),
  transcritor: Transcritor = new TranscritorFixo(transcricao),
) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const catalogo = await catalogoComSeed();
  const mensageiro = new MensageiroEspiao();
  const transcricoes = new RegistroDeTranscricoesEmMemoria();
  const relogio = new RelogioFixo();
  const descarte = new DescarteDeAudioEspiao();
  const caso = new AtenderMensagemWhatsApp(
    repositorio,
    mensageiro,
    transcritor,
    transcricoes,
    descarte,
    new GeradorDeIdSequencial(),
    relogio,
    new RegistrarRelatoDoAgricultor(repositorio, extrator, relogio),
    undefined,
    undefined,
    undefined,
    undefined,
    new MontadorDeChecklist(catalogo),
  );
  return { repositorio, mensageiro, transcricoes, descarte, caso, extrator };
};

const telefone = '5565999990009';
const texto = (t: string) => ({ tipo: 'texto', telefone, nomePerfil: 'Zé', texto: t }) as const;
const audio = { tipo: 'audio', telefone, referenciaDoAudio: 'a.ogg' } as const;

/** Número que já recebeu a pergunta e respondeu SIM. */
const comAceite = async (...args: Parameters<typeof montar>) => {
  const m = await montar(...args);
  await m.caso.executar(texto('oi'));
  await m.caso.executar(texto('sim'));
  return m;
};

/** Ficha do WhatsApp que já aceitou o consentimento, sem nada na conversa ainda. */
const semearComAceite = async (repositorio: RepositorioDeFichasEmMemoria, numero = telefone) => {
  const agora = new Date('2026-11-28T12:00:00Z');
  const ficha = novaFicha({
    id: 'ficha-1',
    nomeResponsavel: 'Zé',
    telefone: numero,
    municipio: '',
    uf: 'MT',
    origem: 'whatsapp',
    agora,
  });
  ficha.marcarConsentimentoPedido(agora);
  ficha.registrarConsentimento({ aceito: true, em: agora, versao: 'teste', canal: 'whatsapp' });
  ficha.informarNome('Zé Exemplo', agora);
  await repositorio.salvar(ficha);
};

describe('AtenderMensagemWhatsApp: consentimento', () => {
  it('número desconhecido: cria ficha só com o telefone e pede consentimento', async () => {
    const { repositorio, mensageiro, caso } = await montar();
    expect(await caso.executar(texto('sim'))).toEqual({ acao: 'ficha-criada', fichaId: 'ficha-1' });
    const ficha = await repositorio.buscarPorId('ficha-1');
    expect(ficha?.origem).toBe('whatsapp');
    expect(ficha?.nomeResponsavel).toBe('Agricultor(a)');
    expect(ficha?.consentiu).toBe(false);
    expect(mensageiro.enviadas[0]?.texto).toMatch(
      /automática da Produdoc.*até 15 dias.*continua escrito.*SIM ou NÃO.*só é usado para entender/,
    );
  });

  it('SIM registra data, versão e canal, guarda o nome e manda o próximo passo', async () => {
    const { repositorio, mensageiro } = await comAceite();
    const ficha = await repositorio.buscarPorId('ficha-1');
    expect(ficha?.consentimento).toEqual({
      aceito: true,
      em: new Date('2026-11-28T12:00:00Z'),
      versao: '2026-11-28.7',
      canal: 'whatsapp',
    });
    expect(ficha?.nomeResponsavel).toBe('Zé');
    expect(mensageiro.enviadas[1]?.texto).toMatch(/nome completo/);
  });

  it('NÃO registra a recusa e passa a dar só a orientação geral', async () => {
    const { repositorio, mensageiro, caso } = await montar();
    await caso.executar(texto('oi'));
    expect((await caso.executar(texto('Não.'))).acao).toBe('consentimento-recusado');
    expect((await caso.executar(texto('tenho 20 hectares'))).acao).toBe('aguardando-consentimento');
    expect((await repositorio.buscarPorId('ficha-1'))?.consentiu).toBe(false);
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/não vamos anotar.*CAR.*escreva SIM/);
  });

  it.each([
    ['Sim.', 'consentimento-registrado'],
    ['Não, não aceito.', 'consentimento-recusado'],
  ])('resposta "%s" por áudio vale, e o áudio é descartado sem guardar', async (fala, acao) => {
    const { transcricoes, descarte, caso } = await montar(fala);
    await caso.executar(texto('oi'));
    expect((await caso.executar(audio)).acao).toBe(acao);
    expect(await transcricoes.listarPorFicha('ficha-1')).toEqual([]);
    expect(descarte.descartados).toEqual(['a.ogg']);
  });

  it.each([
    ['tenho vinte hectares', new TranscritorFixo('tenho vinte hectares')],
    ['sim com pouca confiança', new TranscritorFixo('sim', 0.2)],
    ['serviço fora do ar', new TranscritorComFalha()],
  ])('áudio sem aceite claro (%s): repete a pergunta e descarta', async (_caso, transcritor) => {
    const { mensageiro, transcricoes, descarte, caso } = await montar(
      '',
      new ExtratorFixo(),
      transcritor,
    );
    await caso.executar(audio);
    expect((await caso.executar(audio)).acao).toBe('aguardando-consentimento');
    expect(await transcricoes.listarPorFicha('ficha-1')).toEqual([]);
    expect(descarte.descartados).toEqual(['a.ogg', 'a.ogg']);
    expect(mensageiro.enviadas[1]?.texto).toMatch(/SIM ou NÃO, escrevendo ou por áudio/);
  });

  it.each([
    ['já respondeu NÃO', [texto('oi'), texto('não')], audio, ['a.ogg']],
    // O áudio longo fica guardado sem ser aberto, à espera do SIM (#120).
    ['manda áudio longo', [texto('oi')], { ...audio, duracaoSegundos: 11 }, []],
  ])('não ouve quem %s', async (_caso, antes, mensagem, descartados) => {
    const { repositorio, descarte, caso } = await montar('sim', new ExtratorFixo(), {
      transcrever: async () => {
        throw new Error('não podia transcrever');
      },
    });
    for (const m of antes) await caso.executar(m);
    const transcrever = vi.spyOn(
      (caso as unknown as { transcritor: Transcritor }).transcritor,
      'transcrever',
    );
    expect((await caso.executar(mensagem)).acao).toBe('aguardando-consentimento');
    expect(transcrever).not.toHaveBeenCalled();
    expect(descarte.descartados).toEqual(descartados);
    expect((await repositorio.buscarPorId('ficha-1'))?.consentiu).toBe(false);
  });

  it('ouve áudio de até 10 segundos', async () => {
    const { caso } = await montar('sim');
    await caso.executar(texto('oi'));
    const r = await caso.executar({ ...audio, duracaoSegundos: 10 });
    expect(r.acao).toBe('consentimento-registrado');
  });

  it('SIM de quem nunca recebeu a pergunta não vale como aceite', async () => {
    const { repositorio, caso } = await montar();
    await repositorio.salvar(
      FichaFamilia.criar({
        id: 'do-painel',
        nomeResponsavel: 'Família Exemplo',
        telefone,
        municipio: '',
        uf: 'MT',
        origem: 'painel',
        agora: new Date('2026-11-28T12:00:00Z'),
      }),
    );
    expect((await caso.executar(texto('sim'))).acao).toBe('aguardando-consentimento');
    expect((await caso.executar(texto('sim'))).acao).toBe('consentimento-registrado');
  });

  it.each(['não entendi', 'quero ajuda'])('"%s" sem aceite chama uma pessoa', async (t) => {
    const { caso } = await montar();
    await caso.executar(texto('oi'));
    expect((await caso.executar(texto(t))).acao).toBe('encaminhado-para-humano');
  });

  it('"quero apagar meus dados" revoga o aceite e registra o pedido', async () => {
    const { repositorio, mensageiro, caso } = await comAceite();
    expect((await caso.executar(texto('Quero apagar meus dados'))).acao).toBe(
      'exclusao-solicitada',
    );
    const ficha = await repositorio.buscarPorId('ficha-1');
    expect(ficha?.consentiu).toBe(false);
    expect(ficha?.eventos.map((e) => e.tipo)).toContain('exclusao-de-dados-pedida');
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/pedido para apagar/);
  });
});

describe('AtenderMensagemWhatsApp: com aceite', () => {
  it('responde só o próximo passo', async () => {
    const { mensageiro, caso } = await comAceite();
    expect((await caso.executar(texto('e agora?'))).acao).toBe('proximo-passo-enviado');
    expect(mensageiro.enviadas).toHaveLength(3);
  });

  it('pedido de ajuda vai para uma pessoa, inclusive por áudio', async () => {
    const { caso } = await comAceite('eu não entendi nada');
    expect(await caso.executar(audio)).toMatchObject({
      acao: 'encaminhado-para-humano',
      texto: 'eu não entendi nada',
    });
  });

  it('guarda a transcrição e a confiança na ficha de quem falou', async () => {
    const { transcricoes, caso } = await comAceite('tenho vinte hectares');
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
    const { mensageiro, transcricoes, caso } = await comAceite('', new ExtratorFixo(), transcritor);
    expect(await caso.executar(audio)).toEqual({ acao: 'audio-nao-entendido', fichaId: 'ficha-1' });
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/clareza.*menos barulho.*mensagem de texto/);
    expect(await transcricoes.listarPorFicha('ficha-1')).toEqual([]);
  });

  it('ignora remetente com telefone inválido', async () => {
    const { mensageiro, caso } = await montar();
    expect(await caso.executar({ tipo: 'texto', telefone: '123', texto: 'oi' })).toEqual({
      acao: 'ignorada',
      motivo: 'TELEFONE_INVALIDO',
    });
    expect(mensageiro.enviadas).toHaveLength(0);
  });

  describe('linha do tempo (#21)', () => {
    const TEL = '5565999990009';
    const conhecida = async (transcricao?: string) => {
      const m = await montar(transcricao);
      await semearComAceite(m.repositorio);
      return m;
    };

    it('número novo: só a pergunta do bot entra, nada do que o agricultor disse', async () => {
      const { repositorio, caso } = await montar();
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'tenho vinte hectares' });
      const eventos = (await repositorio.buscarPorId('ficha-1'))?.eventos.slice(1);
      expect(eventos).toMatchObject([{ tipo: 'mensagem-enviada', automatica: true }]);
    });

    it('pedido de ajuda sem aceite fica destacado sem guardar a fala', async () => {
      const { repositorio, caso } = await montar();
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'oi' });
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'socorro, desmatei' });
      const ficha = await repositorio.buscarPorId('ficha-1');
      expect(ficha?.aguardandoResposta).toBe(true);
      expect(JSON.stringify(ficha?.foto())).not.toContain('desmatei');
    });

    it('guarda texto e transcrição recebidos, e a resposta automática, com a data', async () => {
      const { repositorio, caso } = await conhecida('tenho o CAR');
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
      const { repositorio, caso } = await conhecida();
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'oi' });
      expect((await repositorio.buscarPorId('ficha-1'))?.aguardandoResposta).toBe(false);
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'socorro' });
      const ficha = await repositorio.buscarPorId('ficha-1');
      expect(ficha?.aguardandoResposta).toBe(true);
      expect(ficha?.eventos.at(-2)).toMatchObject({ tipo: 'mensagem-recebida', encaminhada: true });
      expect(ficha?.eventos.at(-1)).toMatchObject({ tipo: 'mensagem-enviada', automatica: true });
    });

    it('se o envio da resposta falhar, a mensagem fica guardada e o atendimento não estoura', async () => {
      const { repositorio, mensageiro, caso } = await conhecida();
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

    it('falha ao enviar a pergunta mantém a ficha, que ainda não foi perguntada', async () => {
      const { repositorio, mensageiro, caso } = await montar();
      mensageiro.enviarTexto = () => Promise.reject(new Error('Evolution fora do ar'));
      const r = await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'oi' });
      expect(r).toMatchObject({ acao: 'recebida-sem-resposta', fichaId: 'ficha-1' });
      expect((await repositorio.buscarPorId('ficha-1'))?.consentimentoPedidoEm).toBeUndefined();
    });

    it('o WhatsApp repetindo a entrega (mesmo id) não duplica a mensagem nem responde de novo', async () => {
      const { repositorio, mensageiro, caso } = await conhecida();
      const mensagem = { tipo: 'texto', id: 'wamid.1', telefone: TEL, texto: 'oi' } as const;
      expect((await caso.executar(mensagem)).acao).toBe('proximo-passo-enviado');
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
      const { repositorio, caso } = await conhecida();
      await caso.executar({ tipo: 'texto', id: 'wamid.9', telefone: TEL, texto: 'oi' });
      expect(
        (await repositorio.buscarPorId('ficha-1'))?.eventos.find(
          (e) => e.tipo === 'mensagem-recebida',
        ),
      ).toMatchObject({
        tipo: 'mensagem-recebida',
        idExterno: 'wamid.9',
      });
    });

    it('LGPD: CPF digitado pelo agricultor fica mascarado na linha do tempo', async () => {
      const { repositorio, caso } = await conhecida();
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'oi' });
      await caso.executar({ tipo: 'texto', telefone: TEL, texto: 'meu cpf é 529.982.247-25' });
      const ficha = await repositorio.buscarPorId('ficha-1');
      expect(JSON.stringify(ficha?.foto().eventos)).not.toContain('529.982.247-25');
      expect(
        ficha?.eventos.find((e) => e.tipo === 'mensagem-recebida' && e.texto.includes('***')),
      ).toBeDefined();
    });

    it('corrida: o que o painel grava durante o envio da resposta do bot não se perde', async () => {
      const { repositorio, mensageiro, caso } = await conhecida();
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

  const montarComValidacao = async (extrator: ExtratorFixo, validador = new ValidadorFixo()) => {
    const repositorio = new RepositorioDeFichasEmMemoria();
    await semearComAceite(repositorio);
    const relogio = new RelogioFixo();
    const caso = new AtenderMensagemWhatsApp(
      repositorio,
      new MensageiroEspiao(),
      new TranscritorFixo(),
      new RegistroDeTranscricoesEmMemoria(),
      new DescarteDeAudioEspiao(),
      new GeradorDeIdSequencial(),
      relogio,
      new RegistrarRelatoDoAgricultor(repositorio, extrator, relogio),
      new ValidarCadastro(repositorio, validador, new PoliticaDeProvedorFixa(), relogio),
    );
    return { repositorio, caso, validador };
  };

  it('com os campos mínimos no primeiro relato, a ficha vira novo-lead com o relatório', async () => {
    const { repositorio, caso } = await montarComValidacao(completo);
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'tenho dez hectares' });
    const ficha = (await repositorio.buscarPorId('ficha-1'))!;
    expect(ficha.etapa).toBe('novo-lead');
    expect(ficha.validacao?.indicador).toBe('precisa-de-atencao');
  });

  it('sem os campos mínimos a ficha continua em coleta, sem chamar o validador', async () => {
    const { repositorio, caso, validador } = await montarComValidacao(new ExtratorFixo());
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi de novo' });
    expect((await repositorio.buscarPorId('ficha-1'))!.etapa).toBe('em-coleta');
    expect(validador.entradas).toHaveLength(0);
  });

  it('falha inesperada da validação não derruba o atendimento', async () => {
    const repositorio = new RepositorioDeFichasEmMemoria();
    const relogio = new RelogioFixo();
    await semearComAceite(repositorio);
    const explode = { executar: async () => Promise.reject(new Error('boom')) };
    const caso = new AtenderMensagemWhatsApp(
      repositorio,
      new MensageiroEspiao(),
      new TranscritorFixo(),
      new RegistroDeTranscricoesEmMemoria(),
      new DescarteDeAudioEspiao(),
      new GeradorDeIdSequencial(),
      relogio,
      new RegistrarRelatoDoAgricultor(repositorio, completo, relogio),
      explode as unknown as ValidarCadastro,
    );
    const r = await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
    expect(r.acao).toBe('proximo-passo-enviado');
  });

  it('pedido de ajuda não dispara a validação', async () => {
    const { caso, validador } = await montarComValidacao(completo);
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
    validador.entradas.length = 0;
    await caso.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'socorro' });
    expect(validador.entradas).toHaveLength(0);
  });
});

describe('AtenderMensagemWhatsApp: relato (extração de dados)', () => {
  const area = () =>
    new ExtratorFixo({
      sugestoes: [{ campo: 'areaHectares', valor: 10, confianca: 0.9, trecho: 'dez hectares' }],
      naoSabe: [],
    });

  it('antes do aceite nada vai ao extrator', async () => {
    const { repositorio, caso, extrator } = await montar('tenho dez hectares', area());
    await caso.executar(texto('tenho dez hectares'));
    await caso.executar(texto('tenho dez hectares'));
    await caso.executar(audio);
    expect(extrator.pedidos).toHaveLength(0);
    expect((await repositorio.buscarPorId('ficha-1'))?.dados.campo('areaHectares')).toBeUndefined();
  });

  it.each([
    ['audio', audio],
    ['texto', texto('tenho dez hectares')],
  ])('com aceite, o relato por %s vira rascunho com a origem certa', async (origem, mensagem) => {
    const { repositorio, caso } = await comAceite('tenho dez hectares', area());
    await caso.executar(mensagem);
    const ficha = await repositorio.buscarPorId('ficha-1');
    expect(ficha?.dados.campo('areaHectares')).toMatchObject({
      valor: 10,
      origem,
      confirmacao: 'rascunho',
    });
  });

  it('pedido de ajuda não passa pelo extrator', async () => {
    const { caso, extrator } = await comAceite('oi', area());
    const antes = extrator.pedidos.length;
    await caso.executar(texto('socorro, medo'));
    expect(extrator.pedidos).toHaveLength(antes);
  });
});

describe('AtenderMensagemWhatsApp: download da mídia', () => {
  const comArmazem = (baixarAudio: (id: string) => Promise<string>) => {
    const repositorio = new RepositorioDeFichasEmMemoria();
    const descarte = new DescarteDeAudioEspiao();
    const transcricoes = new RegistroDeTranscricoesEmMemoria();
    const relogio = new RelogioFixo();
    const caso = new AtenderMensagemWhatsApp(
      repositorio,
      new MensageiroEspiao(),
      new TranscritorFixo('sim'),
      transcricoes,
      descarte,
      new GeradorDeIdSequencial(),
      relogio,
      new RegistrarRelatoDoAgricultor(repositorio, new ExtratorFixo(), relogio),
      undefined,
      { baixarAudio, baixarArquivo: async (id) => ({ referencia: id }) },
    );
    return { caso, descarte, transcricoes };
  };

  it('número novo não tem o áudio baixado', async () => {
    const pedidos: string[] = [];
    const { caso } = comArmazem(async (id) => (pedidos.push(id), `${id}.ogg`));
    await caso.executar(audio);
    expect(pedidos).toEqual([]);
  });

  it('usa o arquivo baixado para descartar e para registrar', async () => {
    const { caso, descarte, transcricoes } = comArmazem(async (id) => `${id}.ogg`);
    await caso.executar(texto('oi'));
    await caso.executar({ ...audio, referenciaDoAudio: 'MSG1' });
    expect(descarte.descartados).toEqual(['MSG1.ogg']);
    await caso.executar({ ...audio, referenciaDoAudio: 'MSG2' });
    expect((await transcricoes.listarPorFicha('ficha-1'))[0]?.referenciaDoAudio).toBe('MSG2.ogg');
  });

  it('não baixa o que não vai ouvir: áudio longo ou de quem recusou', async () => {
    const pedidos: string[] = [];
    const { caso } = comArmazem(async (id) => (pedidos.push(id), `${id}.ogg`));
    await caso.executar(texto('oi'));
    await caso.executar({ ...audio, duracaoSegundos: 60 });
    await caso.executar(texto('não'));
    await caso.executar(audio);
    expect(pedidos).toEqual([]);
  });

  it('download que falha não derruba o atendimento', async () => {
    const { caso } = comArmazem(async () => {
      throw new Error('fora do ar');
    });
    await caso.executar(texto('oi'));
    expect((await caso.executar(audio)).acao).toBe('consentimento-registrado');
  });
});

describe('AtenderMensagemWhatsApp: foto de documento', () => {
  const foto = { tipo: 'arquivo', telefone, referencia: 'MSG9' } as const;
  const preparar = async (
    recebido: ArquivoRecebido,
    tipo?: 'cpf' | 'identidade',
    aceitar = true,
  ) => {
    const repositorio = new RepositorioDeFichasEmMemoria();
    const mensageiro = new MensageiroEspiao();
    const relogio = new RelogioFixo();
    const baixados: string[] = [];
    const caso = new AtenderMensagemWhatsApp(
      repositorio,
      mensageiro,
      new TranscritorFixo(),
      new RegistroDeTranscricoesEmMemoria(),
      new DescarteDeAudioEspiao(),
      new GeradorDeIdSequencial(),
      relogio,
      new RegistrarRelatoDoAgricultor(repositorio, new ExtratorFixo(), relogio),
      undefined,
      {
        baixarAudio: async (id) => id,
        baixarArquivo: async (id) => (
          baixados.push(id),
          'referencia' in recebido && id !== 'MSG9' ? { referencia: `${id}.jpg` } : recebido
        ),
      },
      { identificar: async () => tipo },
      undefined,
      new MontadorDeChecklist(await catalogoComSeed(relogio)),
    );
    await caso.executar(texto('oi'));
    if (aceitar) {
      await caso.executar(texto('sim'));
      await caso.executar(texto('José Exemplo'));
    }
    const documento = async (t: string) =>
      (await repositorio.buscarPorId('ficha-1'))?.documentos.find((d) => d.tipo === t);
    return { caso, mensageiro, baixados, documento, repositorio };
  };

  it('sem aceite, o arquivo nem é baixado', async () => {
    const { caso, baixados } = await preparar({ referencia: 'a.jpg' }, 'cpf', false);
    expect((await caso.executar(foto)).acao).toBe('aguardando-consentimento');
    expect(baixados).toEqual([]);
  });

  it('reconhecido: vira enviado (nunca conferido) e recebe o próximo passo', async () => {
    const { caso, mensageiro, documento } = await preparar({ referencia: 'a.jpg' }, 'cpf');
    expect((await caso.executar(foto)).acao).toBe('documento-recebido');
    expect(await documento('cpf')).toMatchObject({ situacao: 'enviado', anexos: ['a.jpg'] });
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/Recebi o CPF.*RG/);
  });

  it('não reconhecido: pergunta com opções e anexa pelo número', async () => {
    const { caso, mensageiro, documento } = await preparar({ referencia: 'a.pdf' });
    expect((await caso.executar(foto)).acao).toBe('documento-a-identificar');
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/1\) o CPF.*6\) o CAR/);
    expect(mensageiro.enviadas.at(-1)?.texto).not.toMatch(/embargo/);
    expect((await caso.executar(texto('6'))).acao).toBe('documento-recebido');
    expect(await documento('car')).toMatchObject({ situacao: 'enviado', anexos: ['a.pdf'] });
  });

  it('frente e verso: os dois ficam, e o convite ao outro lado só aparece na primeira', async () => {
    const { caso, mensageiro, documento } = await preparar({ referencia: 'a.jpg' }, 'identidade');
    await caso.executar(foto);
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/Se faltou algum lado/);
    await caso.executar({ ...foto, referencia: 'VERSO' });
    expect(mensageiro.enviadas.at(-1)?.texto).not.toMatch(/Se faltou algum lado/);
    expect(await documento('identidade')).toMatchObject({ anexos: ['a.jpg', 'VERSO.jpg'] });
  });

  it('classifica arquivo em item avulso pelo número enviado mesmo após mudança na ficha', async () => {
    const { caso, mensageiro, repositorio } = await preparar({ referencia: 'a.jpg' });
    const f = (await repositorio.buscarPorId('ficha-1'))!;
    const agora = f.criadaEm;
    f.acrescentarItemAvulso(
      { id: 'termo', nome: 'Termo', nomeSimples: 'o termo', camada: 4 },
      agora,
      'tec',
    );
    await repositorio.salvar(f);
    await caso.executar(foto);
    expect(mensageiro.enviadas.at(-1)?.texto).toContain('7) o termo');
    const atual = (await repositorio.buscarPorId('ficha-1'))!;
    atual.dispensarItem('cpf', 'Dispensa de teste', agora, 'tec');
    await repositorio.salvar(atual);
    expect((await caso.executar(texto('7'))).acao).toBe('documento-recebido');
    expect((await repositorio.buscarPorId('ficha-1'))?.checklist.item('termo')).toMatchObject({
      anexos: ['a.jpg'],
      situacao: 'enviado',
    });
  });

  it('duas fotos não reconhecidas: um número vale para as duas', async () => {
    const { caso, documento } = await preparar({ referencia: 'a.jpg' });
    await caso.executar(foto);
    await caso.executar({ ...foto, referencia: 'VERSO' });
    await caso.executar(texto('2'));
    expect(await documento('identidade')).toMatchObject({ anexos: ['a.jpg', 'VERSO.jpg'] });
  });

  it.each([
    ['grande-demais', /até 10 MB/],
    ['formato-nao-aceito', /foto ou PDF/],
  ] as const)('recusado (%s): avisa', async (recusado, aviso) => {
    const { caso, mensageiro } = await preparar({ recusado });
    expect((await caso.executar(foto)).acao).toBe('arquivo-recusado');
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(aviso);
  });
});

describe('AtenderMensagemWhatsApp: CPF por texto ou áudio (#73)', () => {
  const CPF = '52998224725';
  const FALADO = 'cinco dois nove nove oito dois dois quatro sete dois cinco';
  const preparar = async (transcricao = FALADO) => {
    const extrator = new ExtratorFixo();
    const extrair = vi.spyOn(extrator, 'extrair');
    const m = await montar(transcricao, extrator);
    await semearComAceite(m.repositorio);
    const ficha = async () => (await m.repositorio.buscarPorId('ficha-1'))!;
    const documentoCpf = async () => (await ficha()).documentos.find((d) => d.tipo === 'cpf');
    return { ...m, extrair, ficha, documentoCpf };
  };

  it.each([
    ['texto', texto('529.982.247-25')],
    ['áudio', audio],
  ])('por %s: guarda na ficha, marca como enviado e segue', async (_tipo, mensagem) => {
    const { caso, mensageiro, transcricoes, extrair, ficha, documentoCpf } = await preparar();
    expect((await caso.executar(mensagem)).acao).toBe('documento-recebido');
    expect((await ficha()).cpf?.valor).toBe(CPF);
    expect(await documentoCpf()).toMatchObject({ situacao: 'enviado' });
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(
      /Anotei o seu CPF.*nome Zé Exemplo, CPF \*\*\*\.982\.247-\*\*.*SIM ou NÃO/,
    );
    const guardado = JSON.stringify([
      (await ficha()).eventos,
      await transcricoes.listarPorFicha('ficha-1'),
    ]);
    expect(guardado).not.toMatch(/52998224725|529\.982\.247-25|cinco dois nove/);
    expect(guardado).toContain('***.982.247-**');
    expect(extrair).not.toHaveBeenCalled();
  });

  it('número errado: pede para repetir e não guarda', async () => {
    const { caso, mensageiro, ficha, documentoCpf } = await preparar();
    await caso.executar(texto('529.982.247-26'));
    expect((await ficha()).cpf).toBeUndefined();
    expect(await documentoCpf()).toMatchObject({ situacao: 'pendente' });
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/não consegui confirmar.*11 números/i);
    expect(JSON.stringify((await ficha()).eventos)).not.toContain('529.982.247-26');
  });

  it('CPF diferente do cadastrado não sobrescreve: vai para uma pessoa', async () => {
    const { caso, repositorio, ficha, documentoCpf } = await preparar();
    const f = await ficha();
    f.informarCpf(Cpf.criar('11144477735'), new Date('2026-11-28T12:00:00Z'));
    f.atualizarDocumento('cpf', 'pendente', new Date('2026-11-28T12:00:00Z'));
    await repositorio.salvar(f);
    expect((await caso.executar(texto(CPF))).acao).toBe('encaminhado-para-humano');
    expect((await ficha()).cpf?.valor).toBe('11144477735');
    expect(await documentoCpf()).toMatchObject({ situacao: 'pendente' });
  });

  it('com o CPF já enviado, um número solto não é lido como CPF', async () => {
    const { caso, ficha } = await preparar();
    await caso.executar(texto(CPF));
    expect((await caso.executar(texto('11144477735'))).acao).toBe('proximo-passo-enviado');
    expect((await ficha()).cpf?.valor).toBe(CPF);
  });
});

describe('AtenderMensagemWhatsApp: nome completo (#89)', () => {
  const preparar = async (transcricao = 'Meu nome é José da Silva.') => {
    const m = await comAceite(transcricao);
    const ficha = async () => (await m.repositorio.buscarPorId('ficha-1'))!;
    return { ...m, ficha };
  };

  it('depois do aceite pergunta o nome, e o do perfil é só provisório', async () => {
    const { mensageiro, ficha } = await preparar();
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/nome completo/);
    expect((await ficha()).precisaInformarNome).toBe(true);
  });

  it.each([
    ['texto', texto('josé da silva'), 'José da Silva'],
    ['áudio', audio, 'José da Silva'],
    ['frase', texto('me chamo Maria Exemplo'), 'Maria Exemplo'],
  ])('por %s: guarda o nome e passa ao CPF', async (_tipo, mensagem, nome) => {
    const { caso, mensageiro, ficha } = await preparar();
    await caso.executar(mensagem);
    expect((await ficha()).nomeResponsavel).toBe(nome);
    expect((await ficha()).precisaInformarNome).toBe(false);
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/^Ótimo, olá (José|Maria)\. .*CPF/);
  });

  it.each([
    'bom dia',
    'oi tudo bem',
    'Zé',
    'tenho 20 hectares',
    'não quero falar',
    'como faz isso?',
  ])('"%s" não vira nome', async (fala) => {
    const { caso, mensageiro, ficha } = await preparar();
    await caso.executar(texto(fala));
    expect((await ficha()).precisaInformarNome).toBe(true);
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/nome completo/);
  });
});

describe('AtenderMensagemWhatsApp: confirmação de nome e CPF (#89)', () => {
  const preparar = async () => {
    const m = await comAceite();
    await m.caso.executar(texto('José da Silva'));
    await m.caso.executar(texto('529.982.247-25'));
    const ficha = async () => (await m.repositorio.buscarPorId('ficha-1'))!;
    const ultima = () => m.mensageiro.enviadas.at(-1)?.texto;
    return { ...m, ficha, ultima };
  };

  it('depois do nome e do CPF pergunta se está certo, com o CPF mascarado', async () => {
    const { ultima } = await preparar();
    expect(ultima()).toMatch(/nome José da Silva, CPF \*\*\*\.982\.247-\*\*\. Está certo/);
    expect(ultima()).not.toMatch(/529/);
  });

  it('SIM segue para a primeira pergunta sobre a família (#12)', async () => {
    const { caso, ficha, ultima } = await preparar();
    await caso.executar(texto('Sim.'));
    expect((await ficha()).precisaConfirmarIdentificacao).toBe(false);
    expect(ultima()).toMatch(/Quantos hectares/);
  });

  it('NÃO apaga o que a família informou e pergunta o nome de novo', async () => {
    const { caso, ficha, ultima } = await preparar();
    await caso.executar(texto('não'));
    expect((await ficha()).cpf).toBeUndefined();
    expect((await ficha()).precisaInformarNome).toBe(true);
    expect((await ficha()).documentos.find((d) => d.tipo === 'cpf')?.situacao).toBe('pendente');
    expect(ultima()).toMatch(/vamos corrigir.*nome completo/);
    await caso.executar(texto('José de Souza'));
    await caso.executar(texto('111.444.777-35'));
    expect(ultima()).toMatch(/José de Souza, CPF \*\*\*\.444\.777-\*\*/);
  });

  it('outra resposta repete a pergunta', async () => {
    const { caso, ficha, ultima } = await preparar();
    await caso.executar(texto('talvez'));
    expect((await ficha()).precisaConfirmarIdentificacao).toBe(true);
    expect(ultima()).toMatch(/Está certo/);
  });
});
