import { describe, expect, it } from 'vitest';
import { podeVerFicha } from './acesso';
import { ATORES } from './testes/dubles';
import { cenario, novaFicha } from './testes/cenario';

const { tecnicaDaCooperativa: coop, tecnicoDaEmpaer: empaer } = ATORES;

describe('podeVerFicha', () => {
  it('ficha de uma instituição: só quem é dela', () => {
    const f = novaFicha({ id: 'f', telefone: '65999990001' });
    f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', new Date());
    expect(podeVerFicha(coop, f)).toBe(true);
    expect(podeVerFicha(empaer, f)).toBe(false);
  });

  it('ficha sem instituição: ninguém vê antes de virar lead; todos veem na fila geral', () => {
    const f = novaFicha({ id: 'f', telefone: '65999990001', origem: 'whatsapp' });
    expect(podeVerFicha(coop, f)).toBe(false);
    f.mudarEtapa('em-validacao', 'sistema', new Date());
    expect(podeVerFicha(coop, f)).toBe(false);
    f.mudarEtapa('novo-lead', 'sistema', new Date());
    expect(podeVerFicha(coop, f)).toBe(true);
    expect(podeVerFicha(empaer, f)).toBe(true);
  });
});

describe('podeVerFicha: quem pediu uma pessoa (#114)', () => {
  const agora = new Date('2026-11-29T12:00:00Z');
  const emColeta = () => novaFicha({ id: 'f', telefone: '65999990001', origem: 'whatsapp' });
  const pedir = (f: ReturnType<typeof emColeta>) =>
    f.registrarMensagemRecebida({ texto: 'ajuda', formato: 'texto', encaminhada: true }, agora);

  it('aparece na fila geral ainda em coleta, e continua depois da resposta', () => {
    const f = emColeta();
    pedir(f);
    expect(podeVerFicha(coop, f)).toBe(true);
    f.responderAoAgricultor('Já vou ajudar.', 'tec-coop', agora);
    expect(podeVerFicha(coop, f)).toBe(true);
  });

  it('pedido para apagar os dados também precisa de uma pessoa', () => {
    const f = emColeta();
    f.pedirExclusaoDosDados(agora);
    expect(podeVerFicha(empaer, f)).toBe(true);
  });

  it('mensagem comum não torna a ficha visível', () => {
    const f = emColeta();
    f.registrarMensagemRecebida({ texto: 'oi', formato: 'texto', encaminhada: false }, agora);
    expect(podeVerFicha(coop, f)).toBe(false);
  });

  it('ficha de uma instituição continua só dela', () => {
    const f = emColeta();
    f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', agora);
    pedir(f);
    expect(podeVerFicha(empaer, f)).toBe(false);
  });
});

describe('AcessoAFichas', () => {
  it('registra cada acesso na trilha', async () => {
    const { repositorio, trilha, acesso } = cenario();
    const f = novaFicha({ id: 'f', telefone: '65999990001' });
    f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', new Date());
    await repositorio.salvar(f);
    await acesso.abrir(coop, 'f', 'visualizou');
    expect(trilha.registros).toEqual([
      {
        fichaId: 'f',
        usuarioId: 'tec-coop',
        acao: 'visualizou',
        em: new Date('2026-11-29T12:00:00Z'),
      },
    ]);
  });

  it('ficha de outra instituição responde como inexistente e não entra na trilha', async () => {
    const { repositorio, trilha, acesso } = cenario();
    const f = novaFicha({ id: 'f', telefone: '65999990001' });
    f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', new Date());
    await repositorio.salvar(f);
    await expect(acesso.abrir(empaer, 'f', 'visualizou')).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
    expect(trilha.registros).toEqual([]);
  });

  describe('guarda', () => {
    const preparar = async () => {
      const c = cenario();
      const f = novaFicha({ id: 'f', telefone: '65999990001' });
      f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', new Date());
      await c.repositorio.salvar(f);
      return c;
    };

    it('guarda que lança: a ficha não é aberta e nada entra na trilha', async () => {
      const { trilha, acesso } = await preparar();
      await expect(
        acesso.abrir(coop, 'f', 'alterou', () => {
          throw new Error('recusada');
        }),
      ).rejects.toThrow('recusada');
      expect(trilha.registros).toEqual([]);
    });

    it('guarda assíncrona que rejeita também é aguardada antes da trilha', async () => {
      const { trilha, acesso } = await preparar();
      await expect(
        acesso.abrir(coop, 'f', 'alterou', async () => {
          throw new Error('recusada depois');
        }),
      ).rejects.toThrow('recusada depois');
      expect(trilha.registros).toEqual([]);
    });

    it('ficha invisível responde 404 sem chamar a guarda', async () => {
      const { acesso } = await preparar();
      let chamada = false;
      await expect(
        acesso.abrir(empaer, 'f', 'alterou', () => {
          chamada = true;
        }),
      ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
      expect(chamada).toBe(false);
    });

    it('guarda que passa: abre e registra', async () => {
      const { trilha, acesso } = await preparar();
      await acesso.abrir(coop, 'f', 'alterou', () => undefined);
      expect(trilha.registros.map((r) => r.acao)).toEqual(['alterou']);
    });
  });

  it('visivel não registra; registrar grava depois', async () => {
    const { repositorio, trilha, acesso } = cenario();
    const f = novaFicha({ id: 'f', telefone: '65999990001' });
    f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', new Date());
    await repositorio.salvar(f);
    const ficha = await acesso.visivel(coop, 'f');
    expect(trilha.registros).toEqual([]);
    await acesso.registrar(coop, ficha.id, 'alterou');
    expect(trilha.registros.map((r) => r.acao)).toEqual(['alterou']);
    await expect(acesso.visivel(empaer, 'f')).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
  });
});
