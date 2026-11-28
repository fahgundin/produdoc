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
});
