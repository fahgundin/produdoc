import { describe, expect, it } from 'vitest';
import type { Mensageiro } from '../portas/mensageiro';
import { POLITICA_PADRAO_DE_TENTATIVAS, proximaTentativa } from '../politica-de-tentativas';
import { CaixaDeEntradaEmMemoria, CaixaDeSaidaEmMemoria } from '../testes/caixas-em-memoria';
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
import { AtenderMensagemWhatsApp, type MensagemRecebida } from './atender-mensagem-whatsapp';
import { EnviarRespostas } from './enviar-respostas';
import { ProcessarEntrada } from './processar-entrada';
import { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';

const POLITICA = {
  maxTentativas: 3,
  intervaloBaseMs: 60_000,
  intervaloMaximoMs: 600_000,
  travaMs: 120_000,
};
const avancar = (relogio: RelogioFixo, ms: number) => {
  relogio.instante = new Date(relogio.instante.getTime() + ms);
};
const mensagem = (id: string, texto = 'oi'): MensagemRecebida => ({
  tipo: 'texto',
  id,
  telefone: '5565999990009',
  texto,
});

/** Mensageiro que falha enquanto `falhasRestantes` for maior que zero. */
class MensageiroInstavel implements Mensageiro {
  readonly enviadas: string[] = [];
  chamadas = 0;
  constructor(public falhasRestantes = 0) {}
  async enviarTexto(_telefone: string, texto: string) {
    this.chamadas += 1;
    if (this.falhasRestantes > 0) {
      this.falhasRestantes -= 1;
      throw new Error('rede fora 5565999990009');
    }
    this.enviadas.push(texto);
  }
}

const montar = (mensageiro: Mensageiro = new MensageiroEspiao()) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const relogio = new RelogioFixo();
  const saida = new CaixaDeSaidaEmMemoria();
  const entrada = new CaixaDeEntradaEmMemoria();
  const respostas = new EnviarRespostas(saida, mensageiro, repositorio, relogio, POLITICA);
  const atender = new AtenderMensagemWhatsApp(
    repositorio,
    mensageiro,
    new TranscritorFixo(),
    new RegistroDeTranscricoesEmMemoria(),
    new DescarteDeAudioEspiao(),
    new GeradorDeIdSequencial(),
    relogio,
    new RegistrarRelatoDoAgricultor(repositorio, new ExtratorFixo(), relogio),
    undefined,
    undefined,
    undefined,
    respostas,
  );
  const processar = new ProcessarEntrada(entrada, atender, relogio, POLITICA);
  return { repositorio, relogio, saida, entrada, respostas, atender, processar };
};

/**
 * Número novo passa pelo consentimento (#9) antes de qualquer conversa. Aqui ele já aceitou, e o que
 * vem depois é o que cada teste quer ver.
 */
const montarComAceite = async (mensageiro: Mensageiro = new MensageiroEspiao()) => {
  const m = montar(mensageiro);
  await m.processar.receber('inst:c1', mensagem('c1'));
  await m.processar.receber('inst:c2', mensagem('c2', 'sim'));
  await m.processar.processarPendentes();
  return m;
};

const eventos = async (m: Awaited<ReturnType<typeof montarComAceite>>, tipo: string) => {
  const [ficha] = await m.repositorio.listar({});
  return ficha?.eventos.filter((e) => e.tipo === tipo).length ?? 0;
};

describe('proximaTentativa', () => {
  it('dobra a espera, respeita o teto e acaba no limite', () => {
    const t0 = new Date('2026-11-28T12:00:00Z');
    const em = (n: number) => proximaTentativa(POLITICA, n, t0)?.getTime() ?? null;
    expect(em(1)).toBe(t0.getTime() + 60_000);
    expect(em(2)).toBe(t0.getTime() + 120_000);
    expect(em(3)).toBeNull();
    expect(proximaTentativa({ ...POLITICA, maxTentativas: 20 }, 10, t0)?.getTime()).toBe(
      t0.getTime() + 600_000,
    );
    expect(POLITICA_PADRAO_DE_TENTATIVAS.maxTentativas).toBeGreaterThan(1);
  });
});

describe('caixa de entrada', () => {
  it('mensagem repetida (inclusive ao mesmo tempo) é registrada uma vez só', async () => {
    const { processar } = montar();
    const r = await Promise.all([
      processar.receber('inst:1', mensagem('1')),
      processar.receber('inst:1', mensagem('1')),
      processar.receber('inst:1', mensagem('1')),
    ]);
    expect(r.filter((x) => x === 'nova')).toHaveLength(1);
  });

  it('a mesma mensagem reentregue não cria outra ficha nem responde duas vezes', async () => {
    const mensageiro = new MensageiroEspiao();
    const { processar, repositorio } = montar(mensageiro);
    for (let i = 0; i < 3; i += 1) {
      await processar.receber('inst:1', mensagem('1'));
      await processar.processarPendentes();
    }
    expect(await repositorio.listar({})).toHaveLength(1);
    expect(mensageiro.enviadas).toHaveLength(1);
  });

  it('processar a mesma entrada ao mesmo tempo atende uma só vez', async () => {
    const mensageiro = new MensageiroEspiao();
    const { processar, entrada } = montar(mensageiro);
    await processar.receber('inst:1', mensagem('1'));
    const r = await Promise.all([processar.processar('inst:1'), processar.processar('inst:1')]);
    expect(r.map((x) => x.estado).sort()).toEqual(['concluida', 'indisponivel']);
    expect(mensageiro.enviadas).toHaveLength(1);
    expect(entrada.ver('inst:1')).toMatchObject({ estado: 'concluida', tentativas: 1 });
  });

  it('concluir apaga o conteúdo da mensagem da caixa', async () => {
    const { processar, entrada } = montar();
    await processar.receber('inst:1', mensagem('1', 'meu cpf é 52998224725'));
    await processar.processar('inst:1');
    expect(entrada.ver('inst:1')?.mensagem).toBeUndefined();
  });

  it('falha no atendimento: tenta de novo depois da espera e guarda só o tipo do erro', async () => {
    const { processar, entrada, atender, relogio } = montar();
    const original = atender.executar.bind(atender);
    let falhas = 1;
    atender.executar = async (m) => {
      if (falhas-- > 0) throw new Error('connection refused 5565999990009');
      return original(m);
    };
    await processar.receber('inst:1', mensagem('1'));
    expect(await processar.processar('inst:1')).toEqual({
      chave: 'inst:1',
      estado: 'falhou',
      erro: 'Error',
    });
    expect(entrada.ver('inst:1')?.erro).toBe('Error');
    expect(await processar.processarPendentes()).toEqual([]);
    avancar(relogio, 60_000);
    const [r] = await processar.processarPendentes();
    expect(r).toMatchObject({ estado: 'concluida' });
    expect(entrada.ver('inst:1')).toMatchObject({ estado: 'concluida', tentativas: 2 });
  });

  it('esgota as tentativas e deixa a mensagem registrada para recuperação operacional', async () => {
    const { processar, entrada, atender, relogio } = montar();
    atender.executar = async () => {
      throw new Error('banco fora');
    };
    await processar.receber('inst:1', mensagem('1'));
    for (let i = 0; i < 3; i += 1) {
      await processar.processarPendentes();
      avancar(relogio, 600_000);
    }
    expect(entrada.ver('inst:1')).toMatchObject({ estado: 'esgotada', tentativas: 3 });
    expect(await processar.processarPendentes()).toEqual([]);
    expect(await entrada.esgotadas()).toHaveLength(1);
    expect((await entrada.esgotadas())[0]?.mensagem).toBeDefined();
    expect(await entrada.reabrir('inst:1', relogio.agora())).toBe(true);
    expect(entrada.ver('inst:1')).toMatchObject({ estado: 'recebida', tentativas: 0 });
    expect(await entrada.reabrir('inst:1', relogio.agora())).toBe(false);
  });

  it('interrupção no meio: depois do reinício a entrada presa é recuperada e atendida', async () => {
    const { processar, entrada, relogio } = montar();
    await processar.receber('inst:1', mensagem('1'));
    // Simula a API que morreu depois de reivindicar.
    await entrada.reivindicar('inst:1', relogio.agora());
    expect(await processar.processarPendentes()).toEqual([]);
    avancar(relogio, 121_000);
    const [r] = await processar.processarPendentes();
    expect(r).toMatchObject({ estado: 'concluida' });
    expect(entrada.ver('inst:1')?.tentativas).toBe(2);
  });

  it('interrompida vezes demais vai para esgotada, e não em laço', async () => {
    const { processar, entrada, relogio } = montar();
    await processar.receber('inst:1', mensagem('1'));
    for (let i = 0; i < 3; i += 1) {
      await entrada.reivindicar('inst:1', relogio.agora());
      avancar(relogio, 121_000);
      await entrada.recuperarInterrompidas(
        new Date(relogio.agora().getTime() - POLITICA.travaMs),
        POLITICA.maxTentativas,
        relogio.agora(),
      );
    }
    expect(entrada.ver('inst:1')?.estado).toBe('esgotada');
  });

  it('a falha de uma mensagem não impede as outras do lote', async () => {
    const mensageiro = new MensageiroEspiao();
    const { processar, atender } = montar(mensageiro);
    const original = atender.executar.bind(atender);
    atender.executar = async (m) => {
      if (m.id === 'ruim') throw new Error('x');
      return original(m);
    };
    await processar.receber('inst:ruim', { ...mensagem('ruim'), telefone: '5565999990010' });
    await processar.receber('inst:boa', mensagem('boa'));
    const r = await processar.processarPendentes();
    expect(r.map((x) => x.estado).sort()).toEqual(['concluida', 'falhou']);
    expect(mensageiro.enviadas).toHaveLength(1);
  });
});

describe('caixa de saída', () => {
  it('falha no envio: o atendimento fica feito e só a resposta é reenviada, sem repetir a regra de negócio', async () => {
    const mensageiro = new MensageiroInstavel();
    const m = await montarComAceite(mensageiro);
    const antes = {
      recebidas: await eventos(m, 'mensagem-recebida'),
      enviadas: await eventos(m, 'mensagem-enviada'),
    };
    mensageiro.falhasRestantes = 1;
    await m.processar.receber('inst:1', mensagem('1', 'tenho 10 hectares'));
    const [primeira] = await m.processar.processarPendentes();
    expect(primeira).toMatchObject({
      estado: 'concluida',
      resultado: { acao: 'recebida-sem-resposta' },
    });
    expect(await eventos(m, 'mensagem-recebida')).toBe(antes.recebidas + 1);
    expect(await eventos(m, 'mensagem-enviada')).toBe(antes.enviadas);

    // Antes da espera, nada é reenviado.
    expect(await m.respostas.tentarPendentes()).toEqual({ enviadas: 0, falhas: 0 });
    avancar(m.relogio, 60_000);
    expect(await m.respostas.tentarPendentes()).toEqual({ enviadas: 1, falhas: 0 });

    expect(await eventos(m, 'mensagem-recebida')).toBe(antes.recebidas + 1);
    expect(await eventos(m, 'mensagem-enviada')).toBe(antes.enviadas + 1);
    expect((await m.saida.buscar('1:resposta:1'))?.estado).toBe('enviada');
    expect((await m.saida.buscar('1:resposta:1'))?.texto).toBe('');

    // Reentregar a mensagem depois disso não manda outra resposta.
    const enviadasAntes = mensageiro.enviadas.length;
    await m.processar.receber('inst:1', mensagem('1', 'tenho 10 hectares'));
    await m.processar.processarPendentes();
    expect(mensageiro.enviadas).toHaveLength(enviadasAntes);
  });

  it('esgota o envio e deixa a resposta registrada, sem perda silenciosa', async () => {
    const mensageiro = new MensageiroInstavel();
    const m = await montarComAceite(mensageiro);
    mensageiro.falhasRestantes = 99;
    const chamadasAntes = mensageiro.chamadas;
    await m.processar.receber('inst:1', mensagem('1', 'tenho 10 hectares'));
    await m.processar.processarPendentes();
    for (let i = 0; i < 4; i += 1) {
      avancar(m.relogio, 600_000);
      await m.respostas.tentarPendentes();
    }
    expect(mensageiro.chamadas - chamadasAntes).toBe(3);
    const esgotadas = await m.saida.esgotadas();
    expect(esgotadas).toHaveLength(1);
    expect(esgotadas[0]).toMatchObject({ estado: 'esgotada', tentativas: 3, erro: 'Error' });
    expect(esgotadas[0]?.texto).not.toBe('');
    expect(await m.saida.reabrir('1:resposta:1', m.relogio.agora())).toBe(true);
    expect((await m.saida.buscar('1:resposta:1'))?.estado).toBe('pendente');
  });

  it('reinício durante o envio: a resposta presa em "enviando" volta à fila', async () => {
    const { saida, relogio, respostas } = montar(new MensageiroInstavel(99));
    await saida.agendar(
      { chave: 'x:resposta:1', fichaId: 'f', telefone: '5565999990009', texto: 'oi' },
      relogio.agora(),
    );
    await saida.reivindicar('x:resposta:1', relogio.agora());
    avancar(relogio, 121_000);
    expect(await respostas.tentarPendentes()).toMatchObject({ falhas: 1 });
    expect((await saida.buscar('x:resposta:1'))?.tentativas).toBe(2);
  });

  it('interrupção depois de gravar a mensagem e antes de agendar a resposta: a nova tentativa responde', async () => {
    const mensageiro = new MensageiroEspiao();
    const m = await montarComAceite(mensageiro);
    const enviadasAntes = mensageiro.enviadas.length;
    // 1ª tentativa: o atendimento grava a mensagem e a API cai antes de responder.
    const salvar = m.repositorio.salvar.bind(m.repositorio);
    let primeiraGravacao = true;
    m.repositorio.salvar = async (f) => {
      await salvar(f);
      if (primeiraGravacao) {
        primeiraGravacao = false;
        throw new Error('caiu depois de salvar');
      }
    };
    await m.processar.receber('inst:1', mensagem('1', 'tenho 10 hectares'));
    expect(await m.processar.processar('inst:1')).toMatchObject({ estado: 'falhou' });
    expect(mensageiro.enviadas).toHaveLength(enviadasAntes);
    avancar(m.relogio, 60_000);
    expect(await m.processar.processarPendentes()).toMatchObject([{ estado: 'concluida' }]);
    expect(mensageiro.enviadas).toHaveLength(enviadasAntes + 1);
    expect(m.entrada.ver('inst:1')?.estado).toBe('concluida');
    expect(await eventos(m, 'mensagem-recebida')).toBe(1);
  });

  it('sem id na mensagem (debug), o envio é direto e a caixa de saída não é usada', async () => {
    const mensageiro = new MensageiroEspiao();
    const { atender, saida } = montar(mensageiro);
    await atender.executar({ tipo: 'texto', telefone: '5565999990009', texto: 'oi' });
    expect(mensageiro.enviadas).toHaveLength(1);
    expect(await saida.pendentes(new Date('2100-01-01'), 10)).toEqual([]);
  });
});
