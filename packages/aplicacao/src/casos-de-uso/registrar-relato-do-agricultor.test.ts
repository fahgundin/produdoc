import { FichaFamilia } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import type { ExtratorDeDados, ResultadoDaExtracao } from '../portas/extrator-de-dados';
import { ExtratorFixo, RelogioFixo, RepositorioDeFichasEmMemoria } from '../testes/dubles';
import { LIMIAR_DE_CONFIANCA, RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';

const montar = async (resultado: ResultadoDaExtracao, extrator?: ExtratorDeDados) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const fixo = new ExtratorFixo(resultado);
  const ficha = FichaFamilia.criar({
    id: 'ficha-1',
    nomeResponsavel: 'Zé',
    telefone: '5565999990009',
    municipio: 'Cuiabá',
    uf: 'MT',
    origem: 'whatsapp',
    agora: new Date('2026-11-28T11:00:00Z'),
  });
  await repositorio.salvar(ficha);
  const caso = new RegistrarRelatoDoAgricultor(repositorio, extrator ?? fixo, new RelogioFixo());
  return { repositorio, caso, fixo };
};

const sugestao = (confianca: number) =>
  ({ campo: 'areaHectares', valor: 10, confianca, trecho: 'dez hectares' }) as const;

describe('RegistrarRelatoDoAgricultor', () => {
  it('registra a sugestão como rascunho com a origem do relato', async () => {
    const { repositorio, caso } = await montar({ sugestoes: [sugestao(0.9)], naoSabe: [] });
    const r = await caso.executar({
      fichaId: 'ficha-1',
      texto: 'tenho dez hectares',
      origem: 'audio',
      referenciaDoAudio: 'msg.ogg',
    });
    expect(r.registrados).toEqual(['areaHectares']);
    const campo = (await repositorio.buscarPorId('ficha-1'))?.dados.campo('areaHectares');
    expect(campo).toMatchObject({ valor: 10, origem: 'audio', confirmacao: 'rascunho' });
    expect(campo?.precisaRevisao).toBeFalsy();
    expect(campo?.evidenciaDeAudio).toEqual({ transcricao: 'dez hectares', referencia: 'msg.ogg' });
  });

  it('origem texto vira origem texto', async () => {
    const { repositorio, caso } = await montar({ sugestoes: [sugestao(0.9)], naoSabe: [] });
    await caso.executar({ fichaId: 'ficha-1', texto: 'dez hectares', origem: 'texto' });
    const ficha = await repositorio.buscarPorId('ficha-1');
    expect(ficha?.dados.campo('areaHectares')?.origem).toBe('texto');
  });

  it('confiança baixa fica marcada para revisão', async () => {
    const { repositorio, caso } = await montar({
      sugestoes: [sugestao(LIMIAR_DE_CONFIANCA - 0.01)],
      naoSabe: [],
    });
    const r = await caso.executar({ fichaId: 'ficha-1', texto: 'uns dez', origem: 'audio' });
    expect(r.paraRevisar).toEqual(['areaHectares']);
    const ficha = await repositorio.buscarPorId('ficha-1');
    expect(ficha?.dados.campo('areaHectares')?.precisaRevisao).toBe(true);
  });

  it('nunca pede a linha de crédito ao extrator: quem define é o intermediário', async () => {
    const { caso, fixo } = await montar({ sugestoes: [], naoSabe: [] });
    await caso.executar({ fichaId: 'ficha-1', texto: 'quero o pronaf custeio', origem: 'texto' });
    expect(fixo.pedidos[0]?.camposVazios).toContain('areaHectares');
    expect(fixo.pedidos[0]?.camposVazios).not.toContain('linhaDeCredito');
  });

  it('só pede ao extrator os campos ainda vazios', async () => {
    const { repositorio, caso, fixo } = await montar({ sugestoes: [], naoSabe: [] });
    const ficha = (await repositorio.buscarPorId('ficha-1'))!;
    ficha.registrarDado('comunidade', 'Bananal', 'intermediario', new Date());
    await repositorio.salvar(ficha);
    await caso.executar({ fichaId: 'ficha-1', texto: 'oi tudo bem', origem: 'texto' });
    expect(fixo.pedidos[0]?.camposVazios).not.toContain('comunidade');
    expect(fixo.pedidos[0]?.camposVazios).toContain('areaHectares');
  });

  it('não chama o extrator quando todos os campos já estão preenchidos', async () => {
    const { repositorio, caso, fixo } = await montar({ sugestoes: [], naoSabe: [] });
    const ficha = (await repositorio.buscarPorId('ficha-1'))!;
    const t = new Date();
    ficha.registrarDado('comunidade', 'B', 'intermediario', t);
    ficha.registrarDado('areaHectares', 1, 'intermediario', t);
    ficha.registrarDado('tipoDePosse', 'propria', 'intermediario', t);
    ficha.registrarDado('atividades', ['horticultura'], 'intermediario', t);
    ficha.registrarDado('rendaAnualEstimada', 1, 'intermediario', t);
    ficha.registrarDado('objetivo', 'comprar vacas', 'intermediario', t);
    ficha.registrarDado('membros', [], 'intermediario', t);
    await repositorio.salvar(ficha);
    await caso.executar({ fichaId: 'ficha-1', texto: 'qualquer coisa', origem: 'texto' });
    expect(fixo.pedidos).toHaveLength(0);
  });

  it('campo conferido pelo intermediário nunca é sobrescrito, sem derrubar o atendimento', async () => {
    const { repositorio, caso } = await montar({ sugestoes: [sugestao(0.95)], naoSabe: [] });
    const ficha = (await repositorio.buscarPorId('ficha-1'))!;
    ficha.registrarDado('areaHectares', 7, 'intermediario', new Date());
    await repositorio.salvar(ficha);
    // Mesmo que o extrator devolva o campo (adaptador mal comportado), o domínio protege.
    const r = await caso.executar({ fichaId: 'ficha-1', texto: 'dez hectares', origem: 'audio' });
    expect(r.registrados).toEqual([]);
    expect(r.ignorados).toEqual(['areaHectares']);
    const depois = await repositorio.buscarPorId('ficha-1');
    expect(depois?.dados.campo('areaHectares')?.valor).toBe(7);
  });

  it('valor inválido sugerido é ignorado e os demais seguem', async () => {
    const { caso } = await montar({
      sugestoes: [
        { campo: 'areaHectares', valor: -3, confianca: 0.9, trecho: 'x' },
        { campo: 'tipoDePosse', valor: 'arrendada', confianca: 0.9, trecho: 'arrendo' },
      ],
      naoSabe: [],
    });
    const r = await caso.executar({ fichaId: 'ficha-1', texto: 'arrendo', origem: 'texto' });
    expect(r.registrados).toEqual(['tipoDePosse']);
    expect(r.ignorados).toEqual(['areaHectares']);
  });

  it('"não sei" não vira dado e é devolvido', async () => {
    const { repositorio, caso } = await montar({ sugestoes: [], naoSabe: ['areaHectares'] });
    const r = await caso.executar({
      fichaId: 'ficha-1',
      texto: 'não sei o tamanho',
      origem: 'audio',
    });
    expect(r.naoSabe).toEqual(['areaHectares']);
    const ficha = await repositorio.buscarPorId('ficha-1');
    expect(ficha?.dados.preenchidos()).toEqual([]);
  });

  it('campo em "não sei" nunca é gravado, mesmo que o extrator também o sugira', async () => {
    const { repositorio, caso } = await montar({
      sugestoes: [sugestao(0.9)],
      naoSabe: ['areaHectares'],
    });
    const r = await caso.executar({
      fichaId: 'ficha-1',
      texto: 'não sei o tamanho',
      origem: 'texto',
    });
    expect(r.registrados).toEqual([]);
    expect(r.naoSabe).toEqual(['areaHectares']);
    const ficha = await repositorio.buscarPorId('ficha-1');
    expect(ficha?.dados.campo('areaHectares')).toBeUndefined();
  });

  it('sugestão para campo que não foi pedido (já preenchido) é descartada', async () => {
    const { repositorio, caso } = await montar({ sugestoes: [sugestao(0.9)], naoSabe: [] });
    const ficha = (await repositorio.buscarPorId('ficha-1'))!;
    ficha.registrarDado('areaHectares', 5, 'texto', new Date());
    ficha.confirmarDado('areaHectares', 'agricultor', new Date());
    await repositorio.salvar(ficha);
    const r = await caso.executar({ fichaId: 'ficha-1', texto: 'dez hectares', origem: 'texto' });
    expect(r.ignorados).toEqual(['areaHectares']);
    const depois = await repositorio.buscarPorId('ficha-1');
    expect(depois?.dados.campo('areaHectares')).toMatchObject({
      valor: 5,
      confirmacao: 'confirmado-pelo-agricultor',
    });
  });

  it('conferência feita pelo intermediário durante a extração não se perde', async () => {
    const repositorio = new RepositorioDeFichasEmMemoria();
    await repositorio.salvar(
      FichaFamilia.criar({
        id: 'ficha-1',
        nomeResponsavel: 'Zé',
        telefone: '5565999990009',
        municipio: 'Cuiabá',
        uf: 'MT',
        origem: 'whatsapp',
        agora: new Date('2026-11-28T11:00:00Z'),
      }),
    );
    // Enquanto o extrator "pensa", o intermediário confere a posse e corrige a comunidade no painel.
    const lento: ExtratorDeDados = {
      extrair: async () => {
        const f = (await repositorio.buscarPorId('ficha-1'))!;
        f.registrarDado('tipoDePosse', 'propria', 'intermediario', new Date());
        f.registrarDado('comunidade', 'Bananal', 'intermediario', new Date());
        await repositorio.salvar(f);
        return {
          sugestoes: [
            { campo: 'tipoDePosse', valor: 'arrendada', confianca: 0.9, trecho: 'arrendo' },
            { campo: 'areaHectares', valor: 10, confianca: 0.9, trecho: 'dez hectares' },
          ],
          naoSabe: [],
        };
      },
    };
    const caso = new RegistrarRelatoDoAgricultor(repositorio, lento, new RelogioFixo());
    const r = await caso.executar({
      fichaId: 'ficha-1',
      texto: 'arrendo, dez hectares',
      origem: 'texto',
    });
    expect(r.registrados).toEqual(['areaHectares']);
    expect(r.ignorados).toEqual(['tipoDePosse']);
    const ficha = await repositorio.buscarPorId('ficha-1');
    expect(ficha?.dados.campo('tipoDePosse')).toMatchObject({
      valor: 'propria',
      confirmacao: 'confirmado-pelo-intermediario',
    });
    expect(ficha?.dados.campo('comunidade')?.valor).toBe('Bananal');
    expect(ficha?.dados.campo('areaHectares')?.valor).toBe(10);
  });

  it('corrida: o que é gravado durante a extração não é apagado pelo relato', async () => {
    let gravarNoMeio = async () => {};
    const lento: ExtratorDeDados = {
      extrair: async () => {
        await gravarNoMeio();
        return { sugestoes: [sugestao(0.9)], naoSabe: [] };
      },
    };
    const { repositorio, caso } = await montar({ sugestoes: [], naoSabe: [] }, lento);
    gravarNoMeio = async () => {
      const f = (await repositorio.buscarPorId('ficha-1'))!;
      f.registrarMensagemAutomatica('chegou no meio', new Date('2026-11-28T11:30:00Z'));
      await repositorio.salvar(f);
    };
    await caso.executar({ fichaId: 'ficha-1', texto: 'dez hectares', origem: 'texto' });
    const salva = await repositorio.buscarPorId('ficha-1');
    expect(salva?.eventos.map((e) => e.tipo).slice(-2)).toEqual([
      'mensagem-enviada',
      'dado-alterado',
    ]);
    expect(salva?.dados.campo('areaHectares')?.valor).toBe(10);
  });

  describe('extrator externo (provedor de terceiros) só para ficha permitida', () => {
    const area10 = {
      sugestoes: [{ campo: 'areaHectares', valor: 10, confianca: 0.9, trecho: 'dez hectares' }],
      naoSabe: [],
    } as const satisfies ResultadoDaExtracao;

    const montarComExterno = async (permite: boolean) => {
      const repositorio = new RepositorioDeFichasEmMemoria();
      await repositorio.salvar(
        FichaFamilia.criar({
          id: 'ficha-1',
          nomeResponsavel: 'Zé',
          telefone: '5565999990009',
          municipio: 'Cuiabá',
          uf: 'MT',
          origem: 'whatsapp',
          agora: new Date('2026-11-28T11:00:00Z'),
        }),
      );
      const local = new ExtratorFixo({ sugestoes: [], naoSabe: [] });
      const externo = new ExtratorFixo(area10);
      const consultas: string[] = [];
      const caso = new RegistrarRelatoDoAgricultor(repositorio, local, new RelogioFixo(), {
        extrator: externo,
        politica: {
          permite: (ficha) => {
            consultas.push(ficha.id);
            return permite;
          },
        },
      });
      return { caso, repositorio, local, externo, consultas };
    };

    it('ficha permitida: usa o externo', async () => {
      const { caso, local, externo, consultas } = await montarComExterno(true);
      const r = await caso.executar({ fichaId: 'ficha-1', texto: 'dez hectares', origem: 'texto' });
      expect(r.registrados).toEqual(['areaHectares']);
      expect(externo.pedidos).toHaveLength(1);
      expect(local.pedidos).toHaveLength(0);
      expect(consultas).toEqual(['ficha-1']);
    });

    it('ficha NÃO permitida (ex.: real, sem consentimento): a fala nunca chega ao externo', async () => {
      const { caso, local, externo, repositorio } = await montarComExterno(false);
      await caso.executar({ fichaId: 'ficha-1', texto: 'dez hectares', origem: 'texto' });
      expect(externo.pedidos).toHaveLength(0);
      expect(local.pedidos).toHaveLength(1);
      const ficha = await repositorio.buscarPorId('ficha-1');
      expect(ficha?.dados.campo('areaHectares')).toBeUndefined();
    });

    it('a política que falha vale como "não permitido"', async () => {
      const { repositorio } = await montarComExterno(true);
      const externo = new ExtratorFixo(area10);
      const local = new ExtratorFixo();
      const caso = new RegistrarRelatoDoAgricultor(repositorio, local, new RelogioFixo(), {
        extrator: externo,
        politica: {
          permite: () => {
            throw new Error('política quebrada');
          },
        },
      });
      await caso.executar({ fichaId: 'ficha-1', texto: 'dez hectares', origem: 'texto' });
      expect(externo.pedidos).toHaveLength(0);
      expect(local.pedidos).toHaveLength(1);
    });
  });

  it('falha do extrator não derruba o atendimento', async () => {
    const quebrado: ExtratorDeDados = {
      extrair: async () => {
        throw new Error('rede fora');
      },
    };
    const { caso } = await montar({ sugestoes: [], naoSabe: [] }, quebrado);
    const r = await caso.executar({ fichaId: 'ficha-1', texto: 'dez hectares', origem: 'texto' });
    expect(r).toMatchObject({ registrados: [], extracaoFalhou: true });
  });

  it('fala vazia, ou só a marca de áudio sem transcrição, não chama o extrator', async () => {
    const { caso, fixo } = await montar({ sugestoes: [], naoSabe: [] });
    await caso.executar({ fichaId: 'ficha-1', texto: '  ', origem: 'texto' });
    await caso.executar({
      fichaId: 'ficha-1',
      texto: '[áudio recebido — transcrição ainda não disponível]',
      origem: 'audio',
    });
    expect(fixo.pedidos).toHaveLength(0);
  });

  it('ficha inexistente: não faz nada', async () => {
    const { caso } = await montar({ sugestoes: [sugestao(1)], naoSabe: [] });
    const r = await caso.executar({
      fichaId: 'nao-existe',
      texto: 'dez hectares',
      origem: 'texto',
    });
    expect(r.registrados).toEqual([]);
  });
});
