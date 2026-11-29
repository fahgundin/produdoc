import { catalogoInicialDeMT } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { RelogioFixo, RepositorioDeRequisitosEmMemoria } from '../testes/dubles';
import { ATORES } from '../testes/dubles';
import { RevisarRequisito } from './catalogo';
import { CarregarCatalogoInicial } from './carregar-catalogo-inicial';

describe('CarregarCatalogoInicial (seed)', () => {
  it('carrega os 7 documentos como requisitos e o modelo inicial de MT', async () => {
    const catalogo = new RepositorioDeRequisitosEmMemoria();
    await new CarregarCatalogoInicial(catalogo, new RelogioFixo()).executar();
    expect(await catalogo.listar()).toHaveLength(7);
    const [modelo] = await catalogo.listarModelos({ uf: 'MT', situacao: 'ativo' });
    expect(modelo?.dados.requisitoIds).toHaveLength(7);
  });

  it('rodar de novo não desfaz revisões feitas depois', async () => {
    const catalogo = new RepositorioDeRequisitosEmMemoria();
    const relogio = new RelogioFixo();
    const seed = new CarregarCatalogoInicial(catalogo, relogio);
    await seed.executar();
    await new RevisarRequisito(catalogo, relogio).executar({
      ator: ATORES.adminDaCooperativa,
      id: 'cpf',
      mudancas: { nome: 'CPF (revisado)' },
    });
    await seed.executar();
    expect((await catalogo.buscarPorId('cpf'))?.dados.nome).toBe('CPF (revisado)');
    expect(await catalogo.listar()).toHaveLength(7);
  });

  describe('quando o seed é revisado (#134)', () => {
    /** Seed "revisado": mesmo catálogo, com outro órgão emissor no CPF. */
    const seedRevisado = (agora: Date) => {
      const base = catalogoInicialDeMT(agora);
      for (const r of base.requisitos)
        if (r.id === 'cpf') r.revisar({ orgaoEmissor: 'Órgão revisado' }, 'seed-inicial', agora);
      return base;
    };

    it('atualiza o requisito que só o seed já tocou', async () => {
      const catalogo = new RepositorioDeRequisitosEmMemoria();
      const relogio = new RelogioFixo();
      await new CarregarCatalogoInicial(catalogo, relogio).executar();
      relogio.instante = new Date('2026-12-01T12:00:00Z');
      await new CarregarCatalogoInicial(catalogo, relogio, seedRevisado).executar();
      const cpf = await catalogo.buscarPorId('cpf');
      expect(cpf?.dados.orgaoEmissor).toBe('Órgão revisado');
      expect(cpf?.revisadoEm).toEqual(relogio.instante);
      expect((await catalogo.buscarPorId('car'))?.revisadoEm).toEqual(
        new Date('2026-11-28T12:00:00Z'),
      );
    });

    it('não sobrescreve requisito revisado por uma pessoa', async () => {
      const catalogo = new RepositorioDeRequisitosEmMemoria();
      const relogio = new RelogioFixo();
      await new CarregarCatalogoInicial(catalogo, relogio).executar();
      await new RevisarRequisito(catalogo, relogio).executar({
        ator: ATORES.adminDaCooperativa,
        id: 'cpf',
        mudancas: { orgaoEmissor: 'Órgão da cooperativa' },
      });
      await new CarregarCatalogoInicial(catalogo, relogio, seedRevisado).executar();
      expect((await catalogo.buscarPorId('cpf'))?.dados.orgaoEmissor).toBe('Órgão da cooperativa');
    });

    it('rodar de novo sem mudança no seed não altera a data de revisão', async () => {
      const catalogo = new RepositorioDeRequisitosEmMemoria();
      const relogio = new RelogioFixo();
      await new CarregarCatalogoInicial(catalogo, relogio).executar();
      relogio.instante = new Date('2026-12-01T12:00:00Z');
      await new CarregarCatalogoInicial(catalogo, relogio).executar();
      expect((await catalogo.buscarPorId('cpf'))?.revisadoEm).toEqual(
        new Date('2026-11-28T12:00:00Z'),
      );
    });
  });
});
