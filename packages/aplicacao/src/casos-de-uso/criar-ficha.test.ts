import { describe, expect, it } from 'vitest';
import { ATORES, GeradorDeIdSequencial } from '../testes/dubles';
import { cenarioComCatalogo } from '../testes/cenario';
import { CriarFicha, type EntradaCriarFicha } from './criar-ficha';
import { textoDoProximoPasso } from './textos';

const entrada: EntradaCriarFicha = {
  ator: ATORES.tecnicaDaCooperativa,
  nomeResponsavel: 'João Exemplo',
  telefone: '(65) 99999-0002',
  municipio: 'Cáceres',
  uf: 'MT',
};

const montar = async () => {
  const { repositorio, relogio, montador } = await cenarioComCatalogo();
  return {
    repositorio,
    criar: new CriarFicha(repositorio, new GeradorDeIdSequencial(), relogio, montador),
  };
};

describe('CriarFicha', () => {
  it('cria pelo painel já na instituição do ator e com ele como responsável', async () => {
    const { repositorio, criar } = await montar();
    const ficha = await criar.executar(entrada);
    expect(ficha).toMatchObject({ id: 'ficha-1', origem: 'painel', etapa: 'em-conferencia' });
    const salva = await repositorio.buscarPorTelefone('5565999990002');
    expect([salva?.instituicaoId, salva?.intermediarioId]).toEqual(['coop-1', 'tec-coop']);
    expect(salva?.eventos.at(-1)).toMatchObject({ tipo: 'ficha-atribuida', autor: 'tec-coop' });
  });

  it('monta o checklist da ficha a partir do modelo da UF, com o criador como autor', async () => {
    const { repositorio, criar } = await montar();
    await criar.executar(entrada);
    const salva = await repositorio.buscarPorTelefone('5565999990002');
    expect(salva?.checklist.itens.map((i) => i.id)).toEqual([
      'cpf',
      'identidade',
      'comprovante-residencia',
      'caf',
      'comprovante-terra',
      'car',
      'consulta-embargo',
    ]);
    expect(salva?.checklist.historico[0]).toMatchObject({
      tipo: 'modelo-aplicado',
      autor: 'tec-coop',
    });
    expect(salva?.proximoPasso()?.id).toBe('cpf');
  });

  it('UF sem modelo cadastrado: a ficha nasce com o checklist vazio', async () => {
    const { repositorio, criar } = await montar();
    await criar.executar({ ...entrada, uf: 'PA' });
    expect((await repositorio.buscarPorTelefone('5565999990002'))?.checklist.itens).toEqual([]);
  });

  it('sem itens no checklist, o texto ao agricultor não diz que os documentos estão em dia', async () => {
    const { criar } = await montar();
    const ficha = await criar.executar({ ...entrada, uf: 'PA' });
    expect(textoDoProximoPasso(ficha)).toBe(
      'João, o técnico vai falar com você sobre o próximo passo.',
    );
  });

  it('recusa segundo cadastro com o mesmo telefone, mesmo escrito diferente', async () => {
    const { criar } = await montar();
    await criar.executar(entrada);
    await expect(criar.executar({ ...entrada, telefone: '5565999990002' })).rejects.toMatchObject({
      codigo: 'TELEFONE_JA_CADASTRADO',
    });
  });
});
