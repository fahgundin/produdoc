import { describe, expect, it } from 'vitest';
import {
  DescarteDeAudioEspiao,
  ExtratorFixo,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RegistroDeTranscricoesEmMemoria,
  RepositorioDeFichasEmMemoria,
  TranscritorFixo,
} from '../testes/dubles';
import { novaFicha } from '../testes/cenario';
import { AtenderMensagemWhatsApp } from './atender-mensagem-whatsapp';
import { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';

const telefone = '5565999990009';
const agora = new Date('2026-11-29T12:00:00Z');

const montar = async ({ aceite = true, confianca = 0.9, ouvido = 'Poconé' } = {}) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  const relogio = new RelogioFixo(agora);
  const ficha = novaFicha({
    id: 'ficha-1',
    nomeResponsavel: 'Agricultor(a)',
    telefone,
    municipio: '',
    origem: 'whatsapp',
    agora,
  });
  ficha.marcarConsentimentoPedido(agora);
  if (aceite) {
    ficha.registrarConsentimento({ aceito: true, em: agora, versao: 'teste', canal: 'whatsapp' });
  }
  await repositorio.salvar(ficha);
  const caso = new AtenderMensagemWhatsApp(
    repositorio,
    mensageiro,
    new TranscritorFixo(ouvido, confianca),
    new RegistroDeTranscricoesEmMemoria(),
    new DescarteDeAudioEspiao(),
    new GeradorDeIdSequencial(),
    relogio,
    new RegistrarRelatoDoAgricultor(repositorio, new ExtratorFixo(), relogio),
  );
  let antes = 0;
  const falar = (texto: string, id?: string) => {
    antes = mensageiro.enviadas.length;
    return caso.executar({ tipo: 'texto', telefone, texto, ...(id ? { id } : {}) });
  };
  const dizer = async (...falas: string[]) => {
    for (const fala of falas) await falar(fala);
  };
  /** Tudo o que o bot respondeu à última fala escrita. */
  const respostas = () => mensageiro.enviadas.slice(antes).map((e) => e.texto);
  const ultima = () => respostas().join('\n\n');
  const ler = async () => (await repositorio.buscarPorId('ficha-1'))!;
  const roteiro = async () => (await ler()).atendimentoSemCar!;
  /** Até a pergunta sobre a relação com a terra. */
  const ateARelacao = () =>
    dizer(
      'não tenho CAR',
      'José Ferreira da Silva',
      'Poconé, Mato Grosso',
      '529.982.247-25',
      'sim',
      'Sítio Boa Esperança',
      'sim',
      'nunca fiz',
    );
  const salvar = (f: Parameters<typeof repositorio.salvar>[0]) => repositorio.salvar(f);
  return {
    caso,
    repositorio,
    mensageiro,
    falar,
    dizer,
    respostas,
    ultima,
    ler,
    roteiro,
    ateARelacao,
    salvar,
  };
};

describe('início comum (#96, etapas 1 a 5)', () => {
  it('pergunta nome, município, CPF e imóvel, uma coisa por vez', async () => {
    const m = await montar();
    await m.falar('não tenho CAR');
    expect(m.ultima()).toMatch(/nome completo/);
    await m.falar('José Ferreira da Silva');
    expect(m.ultima()).toMatch(/qual município/i);
    await m.falar('Poconé, Mato Grosso');
    expect(m.respostas()).toEqual([
      'Certo, a propriedade fica em Poconé, MT. Qual é o seu CPF? Pode digitar os números ou ' +
        'falar por áudio.',
    ]);
    await m.falar('529.982.247-25');
    await m.falar('sim');
    expect(m.ultima()).toMatch(/Como você chama a propriedade/);
    await m.falar('Sítio Boa Esperança');
    expect(m.ultima()).toMatch(/Sítio Boa Esperança, em Poconé/);
    await m.falar('sim');
    // Já disse que não tem: não pergunta de novo se tem CAR.
    expect(m.ultima()).toMatch(/nunca fez esse cadastro/);
    expect((await m.ler()).municipio).toBe('Poconé');
  });

  it.each([
    ['só o primeiro nome', ['José'], /José, pode me dizer seu nome completo/],
    ['representação', ['estou ajudando meu pai'], /confirmar essa representação/],
    ['só a localidade', ['José da Silva', 'comunidade Santa Luzia'], /qual município/],
    ['dois municípios', ['José da Silva', 'Poconé ou Cáceres'], /Cáceres ou Poconé/],
    ['outra UF', ['José da Silva', 'em Goiás'], /só atendo propriedades em Mato Grosso/],
    ['recusa do CPF', ['José da Silva', 'Poconé', 'não quero passar o CPF'], /pendente.*chama/s],
    [
      'CPF inválido',
      ['José da Silva', 'Poconé', '111.111.111-11'],
      /Não consegui validar esse número de CPF/,
    ],
  ])('%s', async (_caso, falas, esperado) => {
    const m = await montar();
    await m.dizer('não tenho CAR', ...falas);
    expect(m.ultima()).toMatch(esperado);
  });

  it('imóvel: sem nome, várias propriedades e correção', async () => {
    const m = await montar();
    await m.dizer('não tenho CAR', 'José da Silva', 'Poconé', '529.982.247-25', 'sim');
    await m.falar('não sei');
    expect(m.ultima()).toMatch(/Como você identifica esse local/);
    await m.falar('tenho duas propriedades');
    expect(m.ultima()).toMatch(/uma por vez/);
    await m.dizer('Chácara Exemplo', 'não');
    expect((await m.roteiro()).etapa).toBe('imovel');
  });

  it('quem quer fazer o CAR é perguntado se já tem; se tem, vai para uma pessoa', async () => {
    const m = await montar();
    const ficha = await m.ler();
    ficha.informarNome('José da Silva', agora);
    ficha.informarMunicipio('Poconé', agora);
    ficha.iniciarAtendimentoSemCar(false, agora);
    ficha.atualizarAtendimentoSemCar({ cpfRecusado: true }, agora);
    await m.salvar(ficha);
    await m.dizer('Sítio Exemplo', 'sim');
    expect(m.ultima()).toMatch(/já tem o CAR/);
    expect((await m.falar('sim')).acao).toBe('encaminhado-para-humano');
    expect((await m.roteiro()).encerramento).toBe('cadastro-existente');
  });

  it('antes do aceite: explica o motivo, recusa arquivo e dá o canal no NÃO', async () => {
    const m = await montar({ aceite: false });
    await m.falar('não tenho CAR');
    await m.falar('pra quê?');
    expect(m.ultima()).toMatch(/permitir que a equipe/);
    await m.caso.executar({ tipo: 'arquivo', telefone, referencia: 'a' });
    expect(m.ultima()).toMatch(/Antes de guardar esse documento/);
    await m.falar('não');
    expect(m.ultima()).toMatch(/3613-7288/);
  });

  it('a intenção da primeira mensagem de um número novo é preservada', async () => {
    const m = await montar();
    const novo = '5565999990010';
    for (const texto of ['não tenho CAR', 'sim', 'José da Silva']) {
      await m.caso.executar({ tipo: 'texto', telefone: novo, texto });
    }
    expect(m.ultima()).toMatch(/qual município/i);
  });

  it('um "Sim" repetido não é tomado por nome', async () => {
    const m = await montar();
    await m.dizer('não tenho CAR', 'Sim');
    expect(m.ultima()).not.toMatch(/Sim, pode me dizer/);
  });

  it('depois do NÃO ao consentimento nada mais é anotado', async () => {
    const m = await montar({ aceite: false });
    await m.dizer('não', 'não tenho CAR');
    expect((await m.ler()).atendimentoSemCar).toBeUndefined();
  });

  it('depois do SIM a intenção continua sem ser perguntada', async () => {
    const m = await montar({ aceite: false });
    await m.dizer('não tenho CAR', 'sim', 'José da Silva');
    expect(m.ultima()).toMatch(/qual município/i);
  });
});

describe('orientação e plano (#96, etapas 6 a 13)', () => {
  it('do relato ao resumo, salvando o que foi dito', async () => {
    const m = await montar();
    await m.ateARelacao();
    expect(m.ultima()).toMatch(/relação com essa terra/);
    await m.falar('tenho a posse');
    expect(m.ultima()).toMatch(/documento que explique essa posse/);
    await m.falar('tenho uma declaração');
    expect(m.ultima()).toMatch(/mapa, planta ou memorial/);
    await m.falar('não tenho');
    expect(m.ultima()).toMatch(/três coisas.*documento de identificação/s);
    await m.falar('preciso mandar tudo aqui?');
    expect(m.ultima()).toMatch(/não faz a inscrição/);
    await m.falar('tenho');
    expect(m.ultima()).toMatch(/3613-7288.*unidade local verificada.*em Poconé.*declaração/s);
    expect(m.ultima()).toMatch(/Está correto/);
    expect((await m.falar('sim')).acao).toBe('encaminhado-para-humano');
    expect(m.respostas()).toHaveLength(3);
    expect(m.respostas()[0]).toMatch(/Salvei.*ainda não foi feita uma inscrição/s);
    expect(m.respostas()[1]).toMatch(
      /Sítio Boa Esperança — Poconé\/MT.*declaração relatada, ainda não conferida/s,
    );
    const ficha = await m.ler();
    expect(ficha.atendimentoSemCar).toMatchObject({
      etapa: 'concluido',
      relacao: 'posse',
      documentoDaTerra: 'tem',
      mapa: 'nao-tem',
      identificacao: 'tem',
      versaoDaOrientacao: '2026-11-29.2',
    });
    expect(ficha.dados.campo('tipoDePosse')?.confirmacao).toBe('rascunho');
    expect(ficha.aguardandoResposta).toBe(true);
    await m.falar('então meu CAR já está sendo feito?');
    expect(m.ultima()).toMatch(/^Ainda não/);
  });

  it('não copia no resumo o que a família não tem', async () => {
    const m = await montar();
    await m.ateARelacao();
    await m.dizer('é minha', 'não tenho', 'não sei', 'não');
    expect(m.ultima()).not.toMatch(/declaração|você tem o documento/);
    expect(m.ultima()).toMatch(/Não tenho documento da terra/);
  });

  it('assentamento não segue o procedimento geral', async () => {
    const m = await montar();
    await m.ateARelacao();
    await m.falar('é de assentamento');
    expect(m.ultima()).toMatch(/orientação específica/);
    expect((await m.roteiro()).etapa).toBe('confirmar-plano');
  });

  it('quem já disse o papel não é perguntado de novo', async () => {
    const m = await montar();
    await m.ateARelacao();
    await m.falar('tenho a posse e tenho uma declaração');
    expect((await m.roteiro()).etapa).toBe('mapa');
  });

  it('"um escritório fez" vai recuperar o cadastro, sem nova inscrição', async () => {
    const m = await montar();
    await m.dizer('não tenho CAR', 'José da Silva', 'Poconé', '529.982.247-25', 'sim');
    await m.dizer('Sítio Exemplo', 'sim');
    expect((await m.falar('um escritório fez, mas perdi')).acao).toBe('encaminhado-para-humano');
    expect(m.ultima()).toMatch(/recuperar a referência/);
  });

  it.each([
    ['não entendi', /como você passou a usar essa terra/],
    ['qual é a mais perto?', /não consigo confirmar qual unidade/i],
    ['quanto custa?', /custo/],
    ['manda pra mim', /Ainda não consigo fazer esse contato/],
    ['bom dia', /relação com essa terra/],
  ])('"%s" mantém a etapa', async (fala, esperado) => {
    const m = await montar();
    await m.ateARelacao();
    await m.falar(fala);
    expect(m.ultima()).toMatch(esperado);
    expect((await m.roteiro()).etapa).toBe('relacao');
  });

  it('mudança de assunto pergunta antes de pausar', async () => {
    const m = await montar();
    await m.ateARelacao();
    await m.falar('quero consultar meu CAF');
    expect(m.ultima()).toMatch(/pausar este atendimento/);
    await m.falar('não');
    expect(m.ultima()).toMatch(/relação com essa terra/);
    await m.dizer('quero consultar meu CAF', 'sim');
    expect((await m.roteiro()).pausado).toBe(true);
  });

  it('pedido de uma pessoa segue o atendimento comum', async () => {
    const m = await montar();
    await m.ateARelacao();
    expect((await m.falar('quero ajuda')).acao).toBe('encaminhado-para-humano');
    expect((await m.roteiro()).etapa).toBe('relacao');
  });

  it('áudio duvidoso pede para repetir sem avançar', async () => {
    const m = await montar({ confianca: 0.2, ouvido: 'tenho a posse' });
    await m.ateARelacao();
    await m.caso.executar({ tipo: 'audio', telefone, referenciaDoAudio: 'a.ogg' });
    expect(m.ultima()).toMatch(/Não consegui entender essa parte/);
    expect((await m.roteiro()).etapa).toBe('relacao');
  });

  it('áudio claro vale como texto', async () => {
    const m = await montar({ ouvido: 'tenho a posse' });
    await m.ateARelacao();
    await m.caso.executar({ tipo: 'audio', telefone, referenciaDoAudio: 'a.ogg' });
    expect((await m.roteiro()).relacao).toBe('posse');
  });

  it('mensagem repetida não avança duas vezes', async () => {
    const m = await montar();
    await m.ateARelacao();
    await m.falar('tenho a posse', 'wa-1');
    expect((await m.falar('tenho a posse', 'wa-1')).acao).not.toBe('encaminhado-para-humano');
    expect((await m.roteiro()).etapa).toBe('documento-da-terra');
  });

  it('falha de envio não perde o que foi salvo', async () => {
    const m = await montar();
    await m.ateARelacao();
    m.mensageiro.enviarTexto = async () => {
      throw new Error('fora do ar');
    };
    expect((await m.falar('tenho a posse')).acao).toBe('recebida-sem-resposta');
    expect((await m.roteiro()).relacao).toBe('posse');
  });

  it('sem conseguir gravar o plano, não diz que salvou', async () => {
    const m = await montar();
    await m.ateARelacao();
    await m.dizer('é de assentamento');
    const salvar = m.repositorio.salvar.bind(m.repositorio);
    m.repositorio.salvar = async () => {
      throw new Error('banco fora');
    };
    expect(await m.falar('sim')).toEqual({ acao: 'ignorada', motivo: 'FALHA_AO_SALVAR' });
    expect(m.ultima()).toMatch(/não consegui confirmar o salvamento/);
    m.repositorio.salvar = salvar;
  });
});
