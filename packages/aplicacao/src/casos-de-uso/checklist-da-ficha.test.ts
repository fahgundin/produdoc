import { FichaFamilia, Requisito } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { ATORES, GeradorDeIdSequencial } from '../testes/dubles';
import { INSTANTE, cenarioComCatalogo } from '../testes/cenario';
import {
  AcrescentarItemAoChecklist,
  AlterarItemDoChecklist,
  DispensarItemDoChecklist,
  MontarChecklistDaFicha,
  ReativarItemDoChecklist,
} from './checklist-da-ficha';
import { CadastrarModelo } from './catalogo';

const ator = ATORES.tecnicaDaCooperativa;
const admin = ATORES.adminDaCooperativa;

const montar = async () => {
  const c = await cenarioComCatalogo();
  const ids = new GeradorDeIdSequencial();
  // ficha da cooperativa, sem checklist ainda (como antes de montar)
  const vazia = FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Ana',
    telefone: '65999990001',
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'painel',
    agora: INSTANTE,
  });
  vazia.atribuir({ instituicaoId: 'coop-1' }, 'sistema', INSTANTE);
  await c.repositorio.salvar(vazia);
  return {
    ...c,
    ids,
    montarCaso: new MontarChecklistDaFicha(c.acesso, c.montador, c.relogio),
    acrescentar: new AcrescentarItemAoChecklist(c.acesso, c.catalogo, ids, c.relogio),
    dispensar: new DispensarItemDoChecklist(c.acesso, c.relogio),
    reativar: new ReativarItemDoChecklist(c.acesso, c.relogio),
    alterar: new AlterarItemDoChecklist(c.acesso, c.relogio),
  };
};

describe('MontarChecklistDaFicha', () => {
  it('monta pelo modelo da UF, com o usuário da sessão como autor, e registra o acesso', async () => {
    const { montarCaso, repositorio, trilha } = await montar();
    await montarCaso.executar({ ator, fichaId: 'f1' });
    const ficha = await repositorio.buscarPorId('f1');
    expect(ficha?.checklist.itens).toHaveLength(7);
    expect(ficha?.checklist.historico[0]).toMatchObject({ autor: 'tec-coop' });
    expect(trilha.registros.map((r) => r.acao)).toEqual(['alterou']);
  });

  it('mudar o catálogo depois não altera a ficha; só uma ação explícita completa o checklist', async () => {
    const { montarCaso, repositorio, catalogo, relogio, ids } = await montar();
    await montarCaso.executar({ ator, fichaId: 'f1' });
    await catalogo.salvar(
      Requisito.criar({
        id: 'anuencia',
        nome: 'Anuência',
        nomeSimples: 'a autorização do dono',
        descricao: '',
        camada: 3,
        linkDeReferencia: 'https://www.gov.br/incra/pt-br',
        regras: [],
        revisadoPor: 'adm-coop',
        agora: INSTANTE,
      }),
    );
    const modelo = await new CadastrarModelo(catalogo, ids, relogio).executar({
      ator: admin,
      nome: 'MT custeio',
      descricao: '',
      uf: 'MT',
      linhaDeCredito: 'pronaf-custeio',
      requisitoIds: ['cpf', 'anuencia'],
    });
    // nada mudou na ficha
    expect((await repositorio.buscarPorId('f1'))?.checklist.itens).toHaveLength(7);
    // ação explícita, pedindo o modelo novo: entra só o que falta
    await montarCaso.executar({ ator, fichaId: 'f1', modeloId: modelo.id });
    const ficha = await repositorio.buscarPorId('f1');
    expect(ficha?.checklist.itens).toHaveLength(8);
    expect(ficha?.checklist.modeloId).toBe(modelo.id);
  });

  it('modelo informado que não existe → MODELO_NAO_ENCONTRADO', async () => {
    const { montarCaso } = await montar();
    await expect(montarCaso.executar({ ator, fichaId: 'f1', modeloId: 'x' })).rejects.toMatchObject(
      { codigo: 'MODELO_NAO_ENCONTRADO' },
    );
  });

  it('ficha de outra instituição é inexistente para o ator', async () => {
    const { montarCaso } = await montar();
    await expect(
      montarCaso.executar({ ator: ATORES.tecnicoDaEmpaer, fichaId: 'f1' }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
  });
});

describe('ajustes do intermediário no checklist da ficha', () => {
  it('acrescenta um requisito do catálogo e uma exigência avulsa, tudo no histórico', async () => {
    const { montarCaso, acrescentar, catalogo, repositorio } = await montar();
    await montarCaso.executar({ ator, fichaId: 'f1' });
    await catalogo.salvar(
      Requisito.criar({
        id: 'anuencia',
        nome: 'Anuência',
        nomeSimples: 'a autorização do dono',
        descricao: '',
        camada: 3,
        linkDeReferencia: 'https://www.gov.br/incra/pt-br',
        regras: [{ tiposDePosse: ['arrendada'] }],
        revisadoPor: 'adm-coop',
        agora: INSTANTE,
      }),
    );
    await acrescentar.executar({ ator, fichaId: 'f1', requisitoId: 'anuencia' });
    await acrescentar.executar({
      ator,
      fichaId: 'f1',
      avulso: { nome: 'Declaração do banco', nomeSimples: 'o papel do banco', camada: 2 },
    });
    const ficha = await repositorio.buscarPorId('f1');
    expect(ficha?.checklist.itens).toHaveLength(9);
    expect(ficha?.checklist.item('anuencia')?.origem).toBe('intermediario');
    expect(ficha?.checklist.item('ficha-1')).toMatchObject({ nome: 'Declaração do banco' });
    expect(ficha?.checklist.historico.map((e) => e.tipo)).toEqual([
      'modelo-aplicado',
      'item-acrescentado',
      'item-acrescentado',
    ]);
  });

  it('requisito inativo ou inexistente não pode ser acrescentado', async () => {
    const { acrescentar, catalogo } = await montar();
    const inativo = await catalogo.buscarPorId('car');
    inativo?.alterarSituacao('inativo', 'adm', INSTANTE);
    if (inativo) await catalogo.salvar(inativo);
    await expect(
      acrescentar.executar({ ator, fichaId: 'f1', requisitoId: 'car' }),
    ).rejects.toMatchObject({ codigo: 'REQUISITO_INATIVO' });
    await expect(
      acrescentar.executar({ ator, fichaId: 'f1', requisitoId: 'fantasma' }),
    ).rejects.toMatchObject({ codigo: 'REQUISITO_NAO_ENCONTRADO' });
  });

  it('dispensa com motivo e reativa; o progresso e o próximo passo seguem o checklist da ficha', async () => {
    const { montarCaso, dispensar, reativar, repositorio } = await montar();
    await montarCaso.executar({ ator, fichaId: 'f1' });
    await expect(
      dispensar.executar({ ator, fichaId: 'f1', itemId: 'cpf', motivo: ' ' }),
    ).rejects.toMatchObject({ codigo: 'MOTIVO_OBRIGATORIO' });
    await dispensar.executar({ ator, fichaId: 'f1', itemId: 'cpf', motivo: 'Já está na proposta' });
    let ficha = await repositorio.buscarPorId('f1');
    expect(ficha?.proximoPasso()?.id).toBe('identidade');
    expect(ficha?.checklist.item('cpf')?.dispensa).toMatchObject({
      motivo: 'Já está na proposta',
      por: 'tec-coop',
    });
    await reativar.executar({ ator, fichaId: 'f1', itemId: 'cpf' });
    ficha = await repositorio.buscarPorId('f1');
    expect(ficha?.proximoPasso()?.id).toBe('cpf');
  });

  it('altera um item só nesta ficha, sem tocar o catálogo', async () => {
    const { montarCaso, alterar, repositorio, catalogo } = await montar();
    await montarCaso.executar({ ator, fichaId: 'f1' });
    await alterar.executar({
      ator,
      fichaId: 'f1',
      itemId: 'caf',
      mudancas: { nomeSimples: 'o CAF atualizado', validadeEmDias: 365 },
    });
    const ficha = await repositorio.buscarPorId('f1');
    expect(ficha?.checklist.item('caf')).toMatchObject({
      nomeSimples: 'o CAF atualizado',
      validadeEmDias: 365,
    });
    expect((await catalogo.buscarPorId('caf'))?.dados.validadeEmDias).toBeUndefined();
  });

  it('ficha de outra instituição é inexistente para todas as ações', async () => {
    const { dispensar, reativar, alterar, acrescentar } = await montar();
    const outro = ATORES.tecnicoDaEmpaer;
    const naoAchou = { codigo: 'FICHA_NAO_ENCONTRADA' };
    await expect(
      dispensar.executar({ ator: outro, fichaId: 'f1', itemId: 'cpf', motivo: 'x' }),
    ).rejects.toMatchObject(naoAchou);
    await expect(
      reativar.executar({ ator: outro, fichaId: 'f1', itemId: 'cpf' }),
    ).rejects.toMatchObject(naoAchou);
    await expect(
      alterar.executar({ ator: outro, fichaId: 'f1', itemId: 'cpf', mudancas: { nome: 'x' } }),
    ).rejects.toMatchObject(naoAchou);
    await expect(
      acrescentar.executar({ ator: outro, fichaId: 'f1', requisitoId: 'cpf' }),
    ).rejects.toMatchObject(naoAchou);
  });
});
