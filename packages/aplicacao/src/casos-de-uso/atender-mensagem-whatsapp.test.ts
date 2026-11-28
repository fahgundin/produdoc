import { describe, expect, it, vi } from 'vitest';
import { FichaFamilia } from '@produdoc/dominio';
import {
  DescarteDeAudioEspiao,
  ExtratorFixo,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RegistroDeTranscricoesEmMemoria,
  RepositorioDeFichasEmMemoria,
  TranscritorComFalha,
  TranscritorFixo,
} from '../testes/dubles';
import type { ArquivoRecebido } from '../portas/armazem-de-midia';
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
  );
  return { repositorio, mensageiro, transcricoes, descarte, caso, extrator };
};

const telefone = '5565999990009';
const texto = (t: string) => ({ tipo: 'texto', telefone, nomePerfil: 'Zé', texto: t }) as const;
const audio = { tipo: 'audio', telefone, referenciaDoAudio: 'a.ogg' } as const;

/** Número que já recebeu a pergunta e respondeu SIM. */
const comAceite = async (...args: Parameters<typeof montar>) => {
  const m = montar(...args);
  await m.caso.executar(texto('oi'));
  await m.caso.executar(texto('sim'));
  return m;
};

describe('AtenderMensagemWhatsApp: consentimento', () => {
  it('número desconhecido: cria ficha só com o telefone e pede consentimento', async () => {
    const { repositorio, mensageiro, caso } = montar();
    expect(await caso.executar(texto('sim'))).toEqual({ acao: 'ficha-criada', fichaId: 'ficha-1' });
    const ficha = await repositorio.buscarPorId('ficha-1');
    expect(ficha?.origem).toBe('whatsapp');
    expect(ficha?.nomeResponsavel).toBe('Agricultor(a)');
    expect(ficha?.consentiu).toBe(false);
    expect(mensageiro.enviadas[0]?.texto).toMatch(
      /automática da Produdoc.*SIM ou NÃO.*só é usado para entender/,
    );
  });

  it('SIM registra data, versão e canal, guarda o nome e manda o próximo passo', async () => {
    const { repositorio, mensageiro } = await comAceite();
    const ficha = await repositorio.buscarPorId('ficha-1');
    expect(ficha?.consentimento).toEqual({
      aceito: true,
      em: new Date('2026-11-28T12:00:00Z'),
      versao: '2026-11-28.5',
      canal: 'whatsapp',
    });
    expect(ficha?.nomeResponsavel).toBe('Zé');
    expect(mensageiro.enviadas[1]?.texto).toMatch(/próximo passo é o CPF/);
  });

  it('NÃO registra a recusa e passa a dar só a orientação geral', async () => {
    const { repositorio, mensageiro, caso } = montar();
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
    const { transcricoes, descarte, caso } = montar(fala);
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
    const { mensageiro, transcricoes, descarte, caso } = montar(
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
    ['já respondeu NÃO', [texto('oi'), texto('não')], audio],
    ['manda áudio longo', [texto('oi')], { ...audio, duracaoSegundos: 11 }],
  ])('não ouve quem %s', async (_caso, antes, mensagem) => {
    const { repositorio, descarte, caso } = montar('sim', new ExtratorFixo(), {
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
    expect(descarte.descartados).toEqual(['a.ogg']);
    expect((await repositorio.buscarPorId('ficha-1'))?.consentiu).toBe(false);
  });

  it('ouve áudio de até 10 segundos', async () => {
    const { caso } = montar('sim');
    await caso.executar(texto('oi'));
    const r = await caso.executar({ ...audio, duracaoSegundos: 10 });
    expect(r.acao).toBe('consentimento-registrado');
  });

  it('SIM de quem nunca recebeu a pergunta não vale como aceite', async () => {
    const { repositorio, caso } = montar();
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
    const { caso } = montar();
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
    expect(ficha?.eventos.at(-1)?.tipo).toBe('exclusao-de-dados-pedida');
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
    const { mensageiro, caso } = montar();
    expect(await caso.executar({ tipo: 'texto', telefone: '123', texto: 'oi' })).toEqual({
      acao: 'ignorada',
      motivo: 'TELEFONE_INVALIDO',
    });
    expect(mensageiro.enviadas).toHaveLength(0);
  });
});

describe('AtenderMensagemWhatsApp: relato (extração de dados)', () => {
  const area = () =>
    new ExtratorFixo({
      sugestoes: [{ campo: 'areaHectares', valor: 10, confianca: 0.9, trecho: 'dez hectares' }],
      naoSabe: [],
    });

  it('antes do aceite nada vai ao extrator', async () => {
    const { repositorio, caso, extrator } = montar('tenho dez hectares', area());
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
  const preparar = async (recebido: ArquivoRecebido, tipo?: 'cpf', aceitar = true) => {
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
      {
        baixarAudio: async (id) => id,
        baixarArquivo: async (id) => (baixados.push(id), recebido),
      },
      { identificar: async () => tipo },
    );
    await caso.executar(texto('oi'));
    if (aceitar) await caso.executar(texto('sim'));
    const documento = async (t: string) =>
      (await repositorio.buscarPorId('ficha-1'))?.documentos.find((d) => d.tipo === t);
    return { caso, mensageiro, baixados, documento };
  };

  it('sem aceite, o arquivo nem é baixado', async () => {
    const { caso, baixados } = await preparar({ referencia: 'a.jpg' }, 'cpf', false);
    expect((await caso.executar(foto)).acao).toBe('aguardando-consentimento');
    expect(baixados).toEqual([]);
  });

  it('reconhecido: vira enviado (nunca conferido) e recebe o próximo passo', async () => {
    const { caso, mensageiro, documento } = await preparar({ referencia: 'a.jpg' }, 'cpf');
    expect((await caso.executar(foto)).acao).toBe('documento-recebido');
    expect(await documento('cpf')).toMatchObject({ situacao: 'enviado', anexo: 'a.jpg' });
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/Recebi o CPF.*RG/);
  });

  it('não reconhecido: pergunta com opções e anexa pelo número', async () => {
    const { caso, mensageiro, documento } = await preparar({ referencia: 'a.pdf' });
    expect((await caso.executar(foto)).acao).toBe('documento-a-identificar');
    expect(mensageiro.enviadas.at(-1)?.texto).toMatch(/1\) o CPF.*6\) o CAR/);
    expect(mensageiro.enviadas.at(-1)?.texto).not.toMatch(/embargo/);
    expect((await caso.executar(texto('6'))).acao).toBe('documento-recebido');
    expect(await documento('car')).toMatchObject({ situacao: 'enviado', anexo: 'a.pdf' });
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
