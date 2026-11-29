import { Usuario } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { cenario, novaFicha } from '../testes/cenario';
import { ATORES, GeradorDeIdSequencial, RepositorioDeUsuariosEmMemoria } from '../testes/dubles';
import {
  AlterarAcaoDeRegularizacao,
  ConsultarAndamentoDasAcoes,
  CriarAcaoDeRegularizacao,
  MudarEstadoDaAcao,
} from './acoes-de-regularizacao';

const {
  tecnicaDaCooperativa: tecnica,
  adminDaCooperativa: admin,
  tecnicoDaEmpaer: empaer,
} = ATORES;

const usuario = (id: string, instituicaoId = 'coop-1', ativo = true) =>
  Usuario.restaurar({
    id,
    nome: `Pessoa ${id}`,
    email: `${id}@exemplo.org`,
    instituicaoId,
    papel: 'intermediario',
    senhaCifrada: 'x',
    ativo,
  });

/** Ficha `f1` da cooperativa, `geral` na fila geral. */
const montar = async () => {
  const base = cenario();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  for (const u of [
    usuario('tec-coop'),
    usuario('colega'),
    usuario('inativa', 'coop-1', false),
    usuario('tec-empaer', 'empaer'),
  ]) {
    await usuarios.salvar(u);
  }
  const daCoop = novaFicha({ id: 'f1', telefone: '65999990001' });
  daCoop.atribuir({ instituicaoId: 'coop-1' }, 'sistema', base.relogio.agora());
  const geral = novaFicha({ id: 'geral', telefone: '65999990002' });
  for (const f of [daCoop, geral]) await base.repositorio.salvar(f);
  const { acesso, relogio } = base;
  return {
    ...base,
    usuarios,
    criar: new CriarAcaoDeRegularizacao(acesso, usuarios, new GeradorDeIdSequencial(), relogio),
    alterar: new AlterarAcaoDeRegularizacao(acesso, usuarios, relogio),
    mudarEstado: new MudarEstadoDaAcao(acesso, relogio),
    andamento: new ConsultarAndamentoDasAcoes(acesso),
  };
};

const nova = {
  fichaId: 'f1',
  itemId: 'car',
  descricao: 'Acompanhar o CAR',
  proximoPasso: 'Reunir documentos',
};

/** Ficha da cooperativa já com uma ação aberta; devolve o id dela. */
const comAcao = async (responsavelId = 'tec-coop') => {
  const m = await montar();
  const ficha = await m.criar.executar({
    ator: responsavelId === 'tec-coop' ? tecnica : admin,
    ...nova,
    responsavelId,
  });
  return { ...m, acaoId: ficha.acoes[0]!.id };
};

describe('CriarAcaoDeRegularizacao', () => {
  it('grava a ação com quem está logado como responsável e autor, e registra o acesso', async () => {
    const { criar, repositorio, trilha, relogio } = await montar();
    await criar.executar({ ator: tecnica, ...nova });

    const salva = await repositorio.buscarPorId('f1');
    expect(salva?.acoes).toMatchObject([
      { itemId: 'car', responsavelId: 'tec-coop', estado: 'a-iniciar' },
    ]);
    expect(salva?.acoes[0]?.id).toBeTruthy();
    expect(salva?.acoes[0]?.criadaEm).toEqual(relogio.agora());
    expect(salva?.eventos.at(-1)).toMatchObject({ tipo: 'acao-criada', autor: 'tec-coop' });
    expect((await trilha.daFicha('f1')).map((r) => [r.usuarioId, r.acao])).toEqual([
      ['tec-coop', 'alterou'],
    ]);
  });

  it('o administrador define um colega ativo da instituição como responsável', async () => {
    const { criar, repositorio } = await montar();
    await criar.executar({ ator: admin, ...nova, responsavelId: 'colega' });
    expect((await repositorio.buscarPorId('f1'))?.acoes[0]?.responsavelId).toBe('colega');
  });

  it.each(['tec-empaer', 'inativa', 'ninguem'])(
    'nem o administrador põe %s como responsável',
    async (responsavelId) => {
      const { criar, repositorio, trilha } = await montar();
      await expect(criar.executar({ ator: admin, ...nova, responsavelId })).rejects.toMatchObject({
        codigo: 'INTERMEDIARIO_INVALIDO',
      });
      expect((await repositorio.buscarPorId('f1'))?.acoes).toEqual([]);
      expect(await trilha.daFicha('f1')).toEqual([]);
    },
  );

  it('intermediário só põe a si como responsável', async () => {
    const { criar, trilha } = await montar();
    await expect(
      criar.executar({ ator: tecnica, ...nova, responsavelId: 'colega' }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
    expect(await trilha.daFicha('f1')).toEqual([]);
  });

  it('ficha de outra instituição responde como inexistente, sem registro na trilha', async () => {
    const { criar, repositorio, trilha } = await montar();
    await expect(criar.executar({ ator: empaer, ...nova })).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
    expect((await repositorio.buscarPorId('f1'))?.acoes).toEqual([]);
    expect(await trilha.daFicha('f1')).toEqual([]);
  });

  it('ficha da fila geral não recebe ação: o texto ficaria visível a todas as instituições', async () => {
    const { criar, repositorio, trilha } = await montar();
    for (const ator of [tecnica, admin, empaer]) {
      await expect(criar.executar({ ator, ...nova, fichaId: 'geral' })).rejects.toMatchObject({
        codigo: 'ACOES_EXIGEM_INSTITUICAO',
      });
    }
    expect((await repositorio.buscarPorId('geral'))?.acoes).toEqual([]);
    expect(await trilha.daFicha('geral')).toEqual([]);
  });

  it('só vale para pendência do checklist, e a recusa não grava nada', async () => {
    const { criar, repositorio } = await montar();
    await expect(criar.executar({ ator: tecnica, ...nova, itemId: 'x' })).rejects.toMatchObject({
      codigo: 'ITEM_NAO_ENCONTRADO',
    });
    expect((await repositorio.buscarPorId('f1'))?.acoes).toEqual([]);
  });
});

describe('lead com responsável', () => {
  const leadDeColega = async () => {
    const m = await montar();
    const f = novaFicha({ id: 'lead', telefone: '65999990003', origem: 'whatsapp' });
    f.mudarEtapa('em-validacao', 'sistema', m.relogio.agora());
    f.mudarEtapa('novo-lead', 'sistema', m.relogio.agora());
    f.atribuir(
      { instituicaoId: 'coop-1', intermediarioId: 'colega' },
      'adm-coop',
      m.relogio.agora(),
    );
    await m.repositorio.salvar(f);
    return m;
  };

  it('só ele ou o administrador registra ações enquanto a ficha é lead', async () => {
    const { criar } = await leadDeColega();
    await expect(criar.executar({ ator: tecnica, ...nova, fichaId: 'lead' })).rejects.toMatchObject(
      { codigo: 'ACESSO_NEGADO' },
    );
    await expect(criar.executar({ ator: admin, ...nova, fichaId: 'lead' })).resolves.toBeDefined();
  });

  it('a mesma regra vale para alterar e mudar o estado', async () => {
    const { criar, alterar, mudarEstado } = await leadDeColega();
    const ficha = await criar.executar({ ator: admin, ...nova, fichaId: 'lead' });
    const alvo = { ator: tecnica, fichaId: 'lead', acaoId: ficha.acoes[0]!.id };
    await expect(
      alterar.executar({ ...alvo, mudancas: { proximoPasso: 'x' } }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
    await expect(mudarEstado.executar({ ...alvo, estado: 'em-andamento' })).rejects.toMatchObject({
      codigo: 'ACESSO_NEGADO',
    });
  });
});

describe('AlterarAcaoDeRegularizacao', () => {
  it('qualquer pessoa da instituição atualiza, sem trocar o responsável', async () => {
    const { alterar, repositorio, acaoId } = await comAcao('colega');
    await alterar.executar({
      ator: tecnica,
      fichaId: 'f1',
      acaoId,
      mudancas: { proximoPasso: 'Protocolar', responsavelId: 'colega' },
    });
    expect((await repositorio.buscarPorId('f1'))?.acoes[0]).toMatchObject({
      proximoPasso: 'Protocolar',
      responsavelId: 'colega',
    });
  });

  it('trocar o responsável segue a regra da atribuição', async () => {
    const { alterar, repositorio, acaoId } = await comAcao();
    const alvo = { fichaId: 'f1', acaoId };
    await expect(
      alterar.executar({ ator: tecnica, ...alvo, mudancas: { responsavelId: 'colega' } }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
    await expect(
      alterar.executar({ ator: admin, ...alvo, mudancas: { responsavelId: 'tec-empaer' } }),
    ).rejects.toMatchObject({ codigo: 'INTERMEDIARIO_INVALIDO' });
    await alterar.executar({ ator: admin, ...alvo, mudancas: { responsavelId: ' colega ' } });
    expect((await repositorio.buscarPorId('f1'))?.acoes[0]?.responsavelId).toBe('colega');
  });

  it('intermediário pode trazer a ação para si', async () => {
    const { alterar, repositorio, acaoId } = await comAcao('colega');
    await alterar.executar({
      ator: tecnica,
      fichaId: 'f1',
      acaoId,
      mudancas: { responsavelId: 'tec-coop' },
    });
    expect((await repositorio.buscarPorId('f1'))?.acoes[0]?.responsavelId).toBe('tec-coop');
  });

  it.each([
    [{ acaoId: 'nao-existe' }, 'ACAO_NAO_ENCONTRADA'],
    [{ fichaId: 'nao-existe' }, 'FICHA_NAO_ENCONTRADA'],
  ])('%o → %s', async (alvo, codigo) => {
    const { alterar, acaoId } = await comAcao();
    await expect(
      alterar.executar({
        ator: tecnica,
        fichaId: 'f1',
        acaoId,
        ...alvo,
        mudancas: { responsavelId: 'tec-coop' },
      }),
    ).rejects.toMatchObject({ codigo });
  });

  it('outra instituição não altera', async () => {
    const { alterar, acaoId } = await comAcao();
    await expect(
      alterar.executar({ ator: empaer, fichaId: 'f1', acaoId, mudancas: { proximoPasso: 'x' } }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
  });
});

describe('MudarEstadoDaAcao', () => {
  it('conclui com o autor da sessão sem conferir o documento nem avisar ninguém', async () => {
    const { mudarEstado, repositorio, acaoId } = await comAcao();
    const antes = (await repositorio.buscarPorId('f1'))!;
    await mudarEstado.executar({
      ator: admin,
      fichaId: 'f1',
      acaoId,
      estado: 'concluida',
      justificativa: 'Resposta do órgão recebida',
    });
    const depois = (await repositorio.buscarPorId('f1'))!;
    expect(depois.acoes[0]?.conclusao).toMatchObject({
      por: 'adm-coop',
      justificativa: 'Resposta do órgão recebida',
    });
    expect(depois.checklist.item('car')).toEqual(antes.checklist.item('car'));
    expect(depois.etapa).toBe(antes.etapa);
  });

  it('sem justificativa não conclui, e nada é gravado', async () => {
    const { mudarEstado, repositorio, acaoId } = await comAcao();
    await expect(
      mudarEstado.executar({ ator: tecnica, fichaId: 'f1', acaoId, estado: 'concluida' }),
    ).rejects.toMatchObject({ codigo: 'JUSTIFICATIVA_OBRIGATORIA' });
    expect((await repositorio.buscarPorId('f1'))?.acoes[0]?.estado).toBe('a-iniciar');
  });

  it('reabre e o histórico persiste', async () => {
    const { mudarEstado, repositorio, acaoId } = await comAcao();
    const alvo = { ator: tecnica, fichaId: 'f1', acaoId };
    await mudarEstado.executar({ ...alvo, estado: 'concluida', justificativa: 'feito' });
    await mudarEstado.executar({ ...alvo, estado: 'em-andamento', justificativa: 'reabrindo' });
    const salva = await repositorio.buscarPorId('f1');
    expect(salva?.acoes[0]?.estado).toBe('em-andamento');
    expect(salva?.eventos.filter((e) => e.tipo === 'estado-da-acao-alterado')).toHaveLength(2);
  });

  it('outra instituição e ficha da fila geral não mudam estado', async () => {
    const { mudarEstado, acaoId } = await comAcao();
    await expect(
      mudarEstado.executar({ ator: empaer, fichaId: 'f1', acaoId, estado: 'em-andamento' }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
    await expect(
      mudarEstado.executar({ ator: tecnica, fichaId: 'geral', acaoId, estado: 'em-andamento' }),
    ).rejects.toMatchObject({ codigo: 'ACOES_EXIGEM_INSTITUICAO' });
  });
});

describe('ConsultarAndamentoDasAcoes', () => {
  it('resume as ações abertas e registra a visualização', async () => {
    const { andamento, trilha, acaoId } = await comAcao();
    expect(await andamento.executar(tecnica, 'f1')).toMatchObject({
      abertas: 1,
      concluidas: 0,
      acoes: [{ id: acaoId, itemId: 'car', dependeDe: 'instituicao' }],
    });
    expect((await trilha.daFicha('f1')).at(-1)?.acao).toBe('visualizou');
  });

  it('outra instituição não consulta', async () => {
    const { andamento } = await comAcao();
    await expect(andamento.executar(empaer, 'f1')).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
  });
});
