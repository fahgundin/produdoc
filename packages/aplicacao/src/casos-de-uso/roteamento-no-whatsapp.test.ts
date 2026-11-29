import { FichaFamilia, Instituicao, type DadosDaInstituicao } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import {
  DescarteDeAudioEspiao,
  ExtratorFixo,
  GeradorDeIdSequencial,
  LocalizadorFixo,
  MensageiroEspiao,
  PoliticaDeProvedorFixa,
  RegistroDeTranscricoesEmMemoria,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  RepositorioDeInstituicoesEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  TranscritorFixo,
  ValidadorFixo,
} from '../testes/dubles';
import { AtenderMensagemWhatsApp } from './atender-mensagem-whatsapp';
import { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';
import { RotearLead } from './rotear-lead';
import { ValidarCadastro } from './validar-cadastro';

const telefone = '5565999990001';
const AGORA = new Date('2026-11-28T12:00:00Z');

const instituicao = (id: string, codigo: string, d: Partial<DadosDaInstituicao>) =>
  Instituicao.criar(
    id,
    { nome: id, tipo: 'ater', municipios: [], apelidos: [], intermediarios: [], ...d },
    codigo,
    AGORA,
  );

/** Ficha do WhatsApp com aceite e identificada, em coleta ou já na caixa de leads. */
function ficha(etapa: 'em-coleta' | 'novo-lead', municipio = '') {
  const f = FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Maria Exemplo',
    telefone,
    municipio,
    uf: 'MT',
    origem: 'whatsapp',
    agora: AGORA,
  });
  f.registrarConsentimento({ aceito: true, em: AGORA, versao: 'v', canal: 'whatsapp' });
  if (etapa === 'novo-lead') {
    f.mudarEtapa('em-validacao', 'sistema', AGORA);
    f.mudarEtapa('novo-lead', 'sistema', AGORA);
  }
  return FichaFamilia.restaurar({
    ...f.foto(),
    nomeInformado: true,
    identificacaoConfirmada: true,
  });
}

async function montar(inicial?: FichaFamilia, opcoes: { sem?: 'rotear' } = {}) {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  const relogio = new RelogioFixo(AGORA);
  const instituicoes = new RepositorioDeInstituicoesEmMemoria();
  const localizador = new LocalizadorFixo('Cáceres');
  for (const i of [
    instituicao('sicredi-pocone', 'PD-AAAA01', {
      nome: 'Sicredi Poconé',
      apelidos: ['Sicredi'],
      municipios: ['Poconé'],
    }),
    instituicao('sicredi-caceres', 'PD-AAAA02', {
      nome: 'Sicredi Cáceres',
      apelidos: ['Sicredi'],
      municipios: ['Cáceres'],
    }),
    instituicao('empaer-sinop', 'PD-AAAA03', { nome: 'Empaer Sinop', municipios: ['Sinop'] }),
  ]) {
    await instituicoes.salvar(i);
  }
  if (inicial) await repositorio.salvar(inicial);
  const rotear = new RotearLead(
    repositorio,
    instituicoes,
    new RepositorioDeUsuariosEmMemoria(),
    mensageiro,
    relogio,
  );
  const caso = new AtenderMensagemWhatsApp(
    repositorio,
    mensageiro,
    new TranscritorFixo('sou de Cáceres'),
    new RegistroDeTranscricoesEmMemoria(),
    new DescarteDeAudioEspiao(),
    new GeradorDeIdSequencial(),
    relogio,
    new RegistrarRelatoDoAgricultor(repositorio, new ExtratorFixo(), relogio),
    new ValidarCadastro(
      repositorio,
      new ValidadorFixo(),
      new PoliticaDeProvedorFixa(false),
      relogio,
    ),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    opcoes.sem === 'rotear' ? undefined : rotear,
    localizador,
  );
  let n = 0;
  const dizer = (texto: string) =>
    caso.executar({ tipo: 'texto', id: `m${(n += 1)}`, telefone, texto });
  const localizacao = (latitude: number, longitude: number) =>
    caso.executar({ tipo: 'localizacao', id: `m${(n += 1)}`, telefone, latitude, longitude });
  const ler = async () => (await repositorio.buscarPorId('f1'))!;
  const textos = () => mensageiro.enviadas.map((e) => e.texto);
  return { caso, dizer, localizacao, ler, textos, repositorio, localizador };
}

describe('convite pelo QR (#27)', () => {
  it('o código chega no primeiro contato, antes do aceite, e vale depois da validação', async () => {
    const m = await montar();
    await m.dizer('Olá! Quero fazer meu cadastro. Código de convite: PD-AAAA03');
    expect((await m.repositorio.buscarPorTelefone(telefone))?.convite?.codigo).toBe('PD-AAAA03');
  });

  it('roteia logo depois da validação: o lead chega com o relatório e a família é avisada', async () => {
    const f = ficha('em-coleta');
    f.registrarDado('areaHectares', 12, 'texto', AGORA);
    f.registrarDado('tipoDePosse', 'propria', 'texto', AGORA);
    f.registrarDado('atividades', ['horticultura'], 'texto', AGORA);
    const m = await montar(f);
    await m.dizer('PD-AAAA03');
    await m.dizer('minha ficha');
    // A primeira mensagem já traz o código: a validação roda no relato e o roteamento em seguida.
    const atual = await m.ler();
    expect(atual.etapa).toBe('novo-lead');
    expect(atual.validacao).toBeDefined();
    expect(atual.instituicaoId).toBe('empaer-sinop');
    const tipos = atual.eventos.map((e) => e.tipo);
    expect(tipos.lastIndexOf('ficha-atribuida')).toBeGreaterThan(tipos.indexOf('etapa-alterada'));
    expect(m.textos()).toContain(
      'Seu cadastro foi para Empaer Sinop, em Sinop. Uma pessoa de lá vai falar com você por aqui.',
    );
  });

  it('sem o roteamento ligado, o lead fica na fila geral', async () => {
    const m = await montar(ficha('novo-lead', 'Cáceres'), { sem: 'rotear' });
    await m.dizer('tenho uma horta');
    expect((await m.ler()).instituicaoId).toBeUndefined();
  });
});

describe('município falado e intermediário citado (#27)', () => {
  it('"sou de Cáceres" preenche o município e leva o lead da fila geral à instituição de lá', async () => {
    const m = await montar(ficha('novo-lead'));
    await m.dizer('sou de Cáceres');
    const atual = await m.ler();
    expect(atual.municipio).toBe('Cáceres');
    expect(atual.origemDoMunicipio).toBe('texto');
    expect(atual.instituicaoId).toBe('sicredi-caceres');
    expect(atual.eventos).toContainEqual(expect.objectContaining({ motivo: 'municipio' }));
  });

  it('o município do painel não é trocado pela fala', async () => {
    const m = await montar(ficha('novo-lead', 'Sinop'));
    await m.dizer('moro em Cáceres');
    expect((await m.ler()).municipio).toBe('Sinop');
  });

  it('menção ambígua: pergunta, e a resposta pelo número escolhe a instituição', async () => {
    const m = await montar(ficha('novo-lead'));
    await m.dizer('quem me atende é o Sicredi');
    expect(m.textos().some((t) => t.startsWith('Você falou de mais de um lugar.'))).toBe(true);
    expect((await m.ler()).escolhaDeInstituicao).toHaveLength(2);

    await m.dizer('2');
    const atual = await m.ler();
    expect(atual.instituicaoId).toBe('sicredi-pocone');
    expect(m.textos().at(-1)).toMatch(/^Seu cadastro foi para Sicredi Poconé, em Poconé\./);
    expect(atual.eventos.findLast((e) => e.tipo === 'mensagem-recebida')).toMatchObject({
      texto: '2',
    });
  });

  it('resposta que não escolhe nada segue o atendimento e a pergunta continua', async () => {
    const m = await montar(ficha('novo-lead'));
    await m.dizer('quem me atende é o Sicredi');
    await m.dizer('tenho uma horta');
    expect((await m.ler()).escolhaDeInstituicao).toHaveLength(2);
    expect((await m.ler()).instituicaoId).toBeUndefined();
  });
});

describe('localização do WhatsApp (#27)', () => {
  it('guarda a coordenada na ficha, deduz o município e roteia; a coordenada não vai à conversa', async () => {
    const m = await montar(ficha('novo-lead'));
    expect(await m.localizacao(-16.07, -57.68)).toEqual({
      acao: 'localizacao-recebida',
      fichaId: 'f1',
    });
    const atual = await m.ler();
    expect(atual.localizacao).toEqual({ latitude: -16.07, longitude: -57.68, em: AGORA });
    expect(atual.municipio).toBe('Cáceres');
    expect(atual.origemDoMunicipio).toBe('localizacao');
    expect(atual.instituicaoId).toBe('sicredi-caceres');
    const conversa = JSON.stringify(atual.eventos);
    expect(conversa).not.toContain('-16.07');
    expect(conversa).toContain('[localização enviada: Cáceres, aproximado]');
    expect(m.textos().at(-1)).toMatch(/^Recebi sua localização: Cáceres\./);
  });

  it('sem município deduzido, só agradece; com município já na ficha, não troca', async () => {
    const m = await montar(ficha('novo-lead', 'Sinop'));
    m.localizador.municipio = undefined;
    await m.localizacao(-10, -55);
    expect(m.textos().at(-1)).toMatch(/^Recebi sua localização\. /);
    expect((await m.ler()).municipio).toBe('Sinop');

    m.localizador.municipio = 'Cáceres';
    await m.localizacao(-16.07, -57.68);
    expect(m.textos().at(-1)).toMatch(/^Recebi sua localização\. /);
    expect((await m.ler()).municipio).toBe('Sinop');
  });

  it('sem aceite, a localização não é guardada e a pergunta se repete', async () => {
    const m = await montar();
    await m.dizer('oi');
    await m.localizacao(-16.07, -57.68);
    const f = (await m.repositorio.buscarPorTelefone(telefone))!;
    expect(f.localizacao).toBeUndefined();
    expect(m.localizador.consultas).toEqual([]);
  });

  it('coordenada impossível é ignorada; entrega repetida também', async () => {
    const m = await montar(ficha('novo-lead'));
    expect(await m.localizacao(200, 0)).toEqual({
      acao: 'ignorada',
      motivo: 'LOCALIZACAO_INVALIDA',
    });
    await m.caso.executar({
      tipo: 'localizacao',
      id: 'x',
      telefone,
      latitude: -16,
      longitude: -57,
    });
    expect(
      await m.caso.executar({
        tipo: 'localizacao',
        id: 'x',
        telefone,
        latitude: -16,
        longitude: -57,
      }),
    ).toEqual({ acao: 'ignorada', motivo: 'MENSAGEM_JA_PROCESSADA' });
  });

  it('com o técnico conversando, guarda sem responder', async () => {
    const f = ficha('novo-lead');
    f.responderAoAgricultor('Bom dia, sou o técnico', 'tec-1', AGORA);
    const m = await montar(f);
    const antes = m.textos().length;
    expect(await m.localizacao(-16.07, -57.68)).toMatchObject({ acao: 'encaminhado-para-humano' });
    expect(m.textos()).toHaveLength(antes);
    expect((await m.ler()).localizacao).toBeDefined();
  });

  it('falha do localizador não derruba o atendimento', async () => {
    const m = await montar(ficha('novo-lead'));
    m.localizador.municipioEm = async () => {
      throw new Error('fora do ar');
    };
    expect(await m.localizacao(-16.07, -57.68)).toMatchObject({ acao: 'localizacao-recebida' });
    expect((await m.ler()).municipio).toBe('');
  });
});
