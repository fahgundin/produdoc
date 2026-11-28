import { describe, expect, it } from 'vitest';
import { GeradorDeIdSequencial, RelogioFixo, RepositorioDeFichasEmMemoria } from '../testes/dubles';
import { CriarFicha, type EntradaCriarFicha } from './criar-ficha';

const entrada: EntradaCriarFicha = {
  nomeResponsavel: 'João Exemplo',
  telefone: '(65) 99999-0002',
  municipio: 'Cáceres',
  uf: 'MT',
  origem: 'painel',
};

const montar = () => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  return {
    repositorio,
    criar: new CriarFicha(repositorio, new GeradorDeIdSequencial(), new RelogioFixo()),
  };
};

describe('CriarFicha', () => {
  it('cria e persiste a ficha com id gerado e telefone normalizado', async () => {
    const { repositorio, criar } = montar();
    const ficha = await criar.executar(entrada);
    expect(ficha.id).toBe('ficha-1');
    expect((await repositorio.buscarPorTelefone('5565999990002'))?.id).toBe('ficha-1');
  });

  it('recusa segundo cadastro com o mesmo telefone, mesmo escrito diferente', async () => {
    const { criar } = montar();
    await criar.executar(entrada);
    await expect(criar.executar({ ...entrada, telefone: '5565999990002' })).rejects.toMatchObject({
      codigo: 'TELEFONE_JA_CADASTRADO',
    });
  });
});
