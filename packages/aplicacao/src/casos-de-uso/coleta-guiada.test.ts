import { Cpf, type EntradaDoCampo, type NomeDoCampo } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import type { ExtratorDeDados, ResultadoDaExtracao } from '../portas/extrator-de-dados';
import { INSTANTE, novaFicha } from '../testes/cenario';
import {
  DescarteDeAudioEspiao,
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
const HISTORIA = 'tenho 12 hectares e quero comprar vacas';

const um = <C extends NomeDoCampo>(campo: C, valor: EntradaDoCampo[C]) =>
  ({ campo, valor, confianca: 0.9, trecho: String(valor) }) as never;

/** Entende a história inteira e, quando há pergunta, a resposta curta daquele campo. */
const extrator: ExtratorDeDados = {
  async extrair(texto, vazios, perguntado): Promise<ResultadoDaExtracao> {
    const achadas = texto.includes('12 hectares')
      ? [um('areaHectares', 12), um('objetivo', 'comprar vacas')]
      : perguntado && texto.startsWith('R:')
        ? [um(perguntado, (perguntado === 'atividades' ? ['avicultura'] : texto.slice(2)) as never)]
        : [];
    const respostas = achadas.map((s: { campo: NomeDoCampo; valor: unknown }) =>
      s.campo === 'tipoDePosse'
        ? { ...s, valor: 'propria' }
        : s.campo === 'areaHectares' && typeof s.valor === 'string'
          ? { ...s, valor: Number(s.valor) }
          : s,
    );
    return {
      sugestoes: respostas.filter((s) => vazios.includes(s.campo)) as never,
      naoSabe: [],
    };
  },
};

const montar = async () => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  const relogio = new RelogioFixo();
  const ficha = novaFicha({
    id: 'f1',
    telefone,
    nomeResponsavel: 'Agricultor(a)',
    origem: 'whatsapp',
  });
  ficha.marcarConsentimentoPedido(INSTANTE);
  ficha.registrarConsentimento({ aceito: true, em: INSTANTE, versao: 't', canal: 'whatsapp' });
  await repositorio.salvar(ficha);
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
  const resposta = () => mensageiro.enviadas.at(-1)!.texto;
  const lida = async () => (await repositorio.buscarPorId('f1'))!;
  const identificar = async () => {
    await dizer('José da Silva');
    await dizer(Cpf.criar('529.982.247-25').valor);
    await dizer('sim');
  };
  return { caso, dizer, resposta, lida, identificar };
};

describe('memória da história contada antes da identificação (#12)', () => {
  it('anota a história, segue com o nome e só devolve depois de nome e CPF', async () => {
    const m = await montar();
    await m.caso.executar({ tipo: 'audio', telefone, referenciaDoAudio: 'a.ogg' });
    expect(m.resposta()).toMatch(/^Anotei o que você contou\. Qual é o seu nome completo/);
    await m.identificar();
    expect(m.resposta()).toMatch(/Entendi assim: .*12 hectares.*comprar vacas.*Está certo/);
  });

  it('depois do SIM pergunta só o que a pessoa não contou, uma coisa por vez', async () => {
    const m = await montar();
    await m.dizer(HISTORIA);
    await m.identificar();
    await m.dizer('sim');
    expect(m.resposta()).toContain('A terra é sua, arrendada');
    expect(m.resposta()).not.toContain('hectares');
    expect(m.resposta().match(/\?/g)).toHaveLength(1);
  });

  it('sem história, começa pela primeira pergunta logo depois da identificação', async () => {
    const m = await montar();
    await m.identificar();
    expect(m.resposta()).toContain('Quantos hectares');
  });

  it('percorre as perguntas e confirma as respostas de uma vez no fim', async () => {
    const m = await montar();
    await m.identificar();
    await m.dizer('R:7');
    expect(m.resposta()).toContain('A terra é sua');
    await m.dizer('R:propria');
    expect(m.resposta()).toContain('planta ou cria');
    await m.dizer('R:aves');
    expect(m.resposta()).toContain('comunidade');
    await m.dizer('R:Santa Luzia');
    expect(m.resposta()).toContain('quer fazer com o crédito');
    await m.dizer('R:fazer um poço');
    expect(m.resposta()).toMatch(/Entendi assim: .*7 hectares.*Santa Luzia.*fazer um poço/);
    await m.dizer('sim');
    expect(m.resposta()).toContain('RG ou a CNH');
    expect((await m.lida()).dados.campo('comunidade')?.confirmacao).toBe(
      'confirmado-pelo-agricultor',
    );
  });

  it('"não sei" pula a pergunta e marca para o intermediário', async () => {
    const m = await montar();
    await m.identificar();
    await m.dizer('não sei');
    expect(m.resposta()).toContain('A terra é sua');
    expect((await m.lida()).camposSemResposta).toEqual(['areaHectares']);
  });

  it('resposta que não dá para entender: repete uma vez e depois pula', async () => {
    const m = await montar();
    await m.identificar();
    await m.dizer('bom dia');
    expect(m.resposta()).toContain('Quantos hectares');
    await m.dizer('bom dia');
    expect(m.resposta()).toContain('A terra é sua');
  });

  it('pular tudo leva aos documentos, sem devolutiva vazia', async () => {
    const m = await montar();
    await m.identificar();
    for (let i = 0; i < 5; i += 1) await m.dizer('não sei');
    expect(m.resposta()).toContain('RG ou a CNH');
  });

  it('história no meio das perguntas é devolvida na hora', async () => {
    const m = await montar();
    await m.identificar();
    await m.dizer(HISTORIA);
    expect(m.resposta()).toMatch(/Entendi assim: .*12 hectares.*comprar vacas/);
    await m.dizer('sim');
    expect(m.resposta()).toContain('A terra é sua');
  });

  it('pedido de ajuda vai para uma pessoa, mas a história não se perde', async () => {
    const m = await montar();
    const r = await m.dizer(
      'olha eu tenho 12 hectares e quero comprar vacas mas tenho medo de fazer errado',
    );
    expect(r.acao).toBe('encaminhado-para-humano');
    expect((await m.lida()).dados.campo('areaHectares')?.valor).toBe(12);
  });
});
