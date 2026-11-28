import { describe, expect, it } from 'vitest';
import { ATORES, GeradorDeIdSequencial } from '../testes/dubles';
import { cenario } from '../testes/cenario';
import { CriarFicha, type EntradaCriarFicha } from './criar-ficha';

const entrada: EntradaCriarFicha = {
  ator: ATORES.tecnicaDaCooperativa,
  nomeResponsavel: 'João Exemplo',
  telefone: '(65) 99999-0002',
  municipio: 'Cáceres',
  uf: 'MT',
};

const montar = () => {
  const { repositorio, relogio } = cenario();
  return { repositorio, criar: new CriarFicha(repositorio, new GeradorDeIdSequencial(), relogio) };
};

describe('CriarFicha', () => {
  it('cria pelo painel já na instituição do ator e com ele como responsável', async () => {
    const { repositorio, criar } = montar();
    const ficha = await criar.executar(entrada);
    expect(ficha).toMatchObject({ id: 'ficha-1', origem: 'painel', etapa: 'em-conferencia' });
    const salva = await repositorio.buscarPorTelefone('5565999990002');
    expect([salva?.instituicaoId, salva?.intermediarioId]).toEqual(['coop-1', 'tec-coop']);
    expect(salva?.eventos.at(-1)).toMatchObject({ tipo: 'ficha-atribuida', autor: 'tec-coop' });
  });

  it('recusa segundo cadastro com o mesmo telefone, mesmo escrito diferente', async () => {
    const { criar } = montar();
    await criar.executar(entrada);
    await expect(criar.executar({ ...entrada, telefone: '5565999990002' })).rejects.toMatchObject({
      codigo: 'TELEFONE_JA_CADASTRADO',
    });
  });
});
