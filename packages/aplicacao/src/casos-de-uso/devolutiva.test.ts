import { Cpf, type FichaFamilia } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import type { ResultadoDaExtracao } from '../portas/extrator-de-dados';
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

const area = (valor: number): ResultadoDaExtracao => ({
  sugestoes: [{ campo: 'areaHectares', valor, confianca: 0.9, trecho: `${valor} hectares` }],
  naoSabe: [],
});

const montar = async (extracoes: Record<string, ResultadoDaExtracao> = {}) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  const relogio = new RelogioFixo();
  const extrator = new ExtratorFixo();
  const pedidos: string[] = [];
  extrator.extrair = async (texto) => {
    pedidos.push(texto);
    return extracoes[texto] ?? { sugestoes: [], naoSabe: [] };
  };
  const caso = new AtenderMensagemWhatsApp(
    repositorio,
    mensageiro,
    new TranscritorFixo('tenho 20 hectares'),
    new RegistroDeTranscricoesEmMemoria(),
    new DescarteDeAudioEspiao(),
    new GeradorDeIdSequencial(),
    relogio,
    new RegistrarRelatoDoAgricultor(repositorio, extrator, relogio),
  );
  const ficha = novaFicha({
    id: 'f1',
    telefone,
    nomeResponsavel: 'Zé Exemplo',
    origem: 'whatsapp',
  });
  ficha.marcarConsentimentoPedido(INSTANTE);
  ficha.registrarConsentimento({ aceito: true, em: INSTANTE, versao: 't', canal: 'whatsapp' });
  ficha.informarNome('Zé Exemplo', INSTANTE);
  await repositorio.salvar(ficha);
  const dizer = (texto: string) => caso.executar({ tipo: 'texto', telefone, texto });
  const resposta = () => mensageiro.enviadas.at(-1)!.texto;
  const lida = async (): Promise<FichaFamilia> => (await repositorio.buscarPorId('f1'))!;
  return { repositorio, caso, dizer, resposta, lida, pedidos };
};

const relato = { 'tenho 20 hectares': area(20) };

describe('devolutiva dos dados extraídos (#13)', () => {
  it('depois do relato, resume o que entendeu e faz uma pergunta só', async () => {
    const { dizer, resposta, lida } = await montar(relato);
    await dizer('tenho 20 hectares');
    expect(resposta()).toContain('tamanho da terra: 20 hectares');
    expect(resposta()).toContain('Responda SIM ou NÃO');
    expect(resposta().match(/\?/g)).toHaveLength(1);
    expect((await lida()).devolutivaPendente).toEqual(['areaHectares']);
  });

  it('vale também para o áudio', async () => {
    const { caso, resposta } = await montar(relato);
    await caso.executar({ tipo: 'audio', telefone, referenciaDoAudio: 'a.ogg' });
    expect(resposta()).toContain('tamanho da terra: 20 hectares');
  });

  it('SIM confirma pelo agricultor (não pelo intermediário) e segue para o próximo passo', async () => {
    const { dizer, resposta, lida } = await montar(relato);
    await dizer('tenho 20 hectares');
    await dizer('Sim');
    const ficha = await lida();
    expect(ficha.dados.campo('areaHectares')?.confirmacao).toBe('confirmado-pelo-agricultor');
    expect(ficha.devolutivaPendente).toEqual([]);
    expect(resposta()).toContain('próximo passo');
    expect(ficha.eventos).toContainEqual(
      expect.objectContaining({ tipo: 'dado-alterado', acao: 'confirmado' }),
    );
  });

  it('NÃO reabre o campo e pede para dizer de novo; o relato seguinte o preenche', async () => {
    const { dizer, resposta, lida } = await montar({ ...relato, 'são 25 hectares': area(25) });
    await dizer('tenho 20 hectares');
    await dizer('não');
    expect(resposta()).toContain('dizer de novo');
    expect((await lida()).dados.emAberto('areaHectares')).toBe(true);
    await dizer('são 25 hectares');
    expect((await lida()).dados.campo('areaHectares')?.valor).toBe(25);
    expect(resposta()).toContain('25 hectares');
  });

  it('correção na própria resposta já é lida e devolvida de novo', async () => {
    const { dizer, resposta, lida, pedidos } = await montar({
      ...relato,
      'são 25 hectares': area(25),
    });
    await dizer('tenho 20 hectares');
    await dizer('Não, são 25 hectares');
    expect(pedidos.at(-1)).toBe('são 25 hectares');
    expect((await lida()).dados.campo('areaHectares')?.valor).toBe(25);
    expect(resposta()).toContain('25 hectares. Está certo?');
  });

  it.each(['não sei', 'bom dia'])('"%s" não confirma nem contesta: fica rascunho', async (t) => {
    const { dizer, resposta, lida } = await montar(relato);
    await dizer('tenho 20 hectares');
    await dizer(t);
    const ficha = await lida();
    expect(ficha.dados.campo('areaHectares')?.confirmacao).toBe('rascunho');
    expect(ficha.dados.emAberto('areaHectares')).toBe(false);
    expect(ficha.devolutivaPendente).toEqual([]);
    expect(resposta()).toContain('próximo passo');
  });

  it('pedido de ajuda vai para uma pessoa e a pergunta continua valendo', async () => {
    const { dizer, lida } = await montar(relato);
    await dizer('tenho 20 hectares');
    expect((await dizer('não entendi')).acao).toBe('encaminhado-para-humano');
    expect((await lida()).devolutivaPendente).toEqual(['areaHectares']);
  });

  it('CPF no meio da conversa encerra a pergunta: o SIM seguinte é do nome e CPF', async () => {
    const { dizer, lida } = await montar(relato);
    await dizer('tenho 20 hectares');
    await dizer('meu CPF é 529.982.247-25');
    expect((await lida()).devolutivaPendente).toEqual([]);
    await dizer('sim');
    expect((await lida()).dados.campo('areaHectares')?.confirmacao).toBe('rascunho');
    expect((await lida()).precisaConfirmarIdentificacao).toBe(false);
  });

  it('não abre devolutiva enquanto o nome e o CPF esperam SIM ou NÃO', async () => {
    const { dizer, resposta, lida } = await montar(relato);
    await dizer('meu CPF é 529.982.247-25');
    await dizer('tenho 20 hectares');
    expect((await lida()).devolutivaPendente).toEqual([]);
    expect(resposta()).toContain('Confira: nome');
  });

  it('"minha ficha" devolve o resumo com CPF mascarado e o que se pergunta em seguida', async () => {
    const { dizer, resposta, lida, repositorio, pedidos } = await montar();
    const ficha = await lida();
    ficha.informarCpf(Cpf.criar('529.982.247-25'), INSTANTE);
    ficha.responderIdentificacao(true, INSTANTE);
    ficha.registrarDado('areaHectares', 20, 'texto', INSTANTE);
    ficha.registrarDado('tipoDePosse', 'propria', 'intermediario', INSTANTE);
    await repositorio.salvar(ficha);
    await dizer('minha ficha');
    expect(resposta()).toContain('CPF: ***.982.247-**');
    expect(resposta()).not.toMatch(/529\.?982\.?247-?25/);
    expect(resposta()).toContain('tamanho da terra: 20 hectares (falta conferir)');
    expect(resposta()).toContain('terra: própria');
    expect(resposta()).toContain('O que a sua família planta ou cria?');
    expect(pedidos).toEqual([]);
  });
});
