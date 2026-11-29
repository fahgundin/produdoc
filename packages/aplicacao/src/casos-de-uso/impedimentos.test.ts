import { Usuario } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { cenario, novaFicha } from '../testes/cenario';
import { ATORES, GeradorDeIdSequencial, RepositorioDeUsuariosEmMemoria } from '../testes/dubles';
import {
  AlterarImpedimento,
  ConsultarResumoDeImpedimentos,
  MudarEstadoDoImpedimento,
  RegistrarImpedimento,
} from './impedimentos';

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
    registrar: new RegistrarImpedimento(acesso, usuarios, new GeradorDeIdSequencial(), relogio),
    alterar: new AlterarImpedimento(acesso, usuarios, relogio),
    mudarEstado: new MudarEstadoDoImpedimento(acesso, relogio),
    resumo: new ConsultarResumoDeImpedimentos(acesso),
  };
};

const novo = {
  fichaId: 'f1',
  tipo: 'garantia-a-avaliar',
  origem: 'consultor',
  proximoPasso: 'Perguntar à instituição quais garantias ela analisa',
} as const;

const comImpedimento = async (responsavelId = 'tec-coop') => {
  const m = await montar();
  const ficha = await m.registrar.executar({
    ator: responsavelId === 'tec-coop' ? tecnica : admin,
    ...novo,
    responsavelId,
  });
  return { ...m, impedimentoId: ficha.impedimentos[0]!.id };
};

describe('RegistrarImpedimento', () => {
  it('grava com quem está logado como responsável e autor, e registra o acesso', async () => {
    const { registrar, repositorio, trilha, relogio } = await montar();
    await registrar.executar({ ator: tecnica, ...novo });
    const salva = await repositorio.buscarPorId('f1');
    expect(salva?.impedimentos).toMatchObject([
      {
        tipo: 'garantia-a-avaliar',
        origem: 'consultor',
        estado: 'a-avaliar',
        responsavelId: 'tec-coop',
        criadoPor: 'tec-coop',
      },
    ]);
    expect(salva?.impedimentos[0]?.id).toBeTruthy();
    expect(salva?.impedimentos[0]?.criadoEm).toEqual(relogio.agora());
    expect(salva?.eventos.at(-1)).toMatchObject({
      tipo: 'impedimento-registrado',
      autor: 'tec-coop',
    });
    expect((await trilha.daFicha('f1')).map((r) => [r.usuarioId, r.acao])).toEqual([
      ['tec-coop', 'alterou'],
    ]);
  });

  it('o administrador define um colega ativo da instituição como responsável', async () => {
    const { registrar, repositorio } = await montar();
    await registrar.executar({ ator: admin, ...novo, responsavelId: 'colega' });
    expect((await repositorio.buscarPorId('f1'))?.impedimentos[0]?.responsavelId).toBe('colega');
  });

  it.each(['tec-empaer', 'inativa', 'ninguem'])(
    'nem o administrador põe %s como responsável',
    async (responsavelId) => {
      const { registrar, repositorio, trilha } = await montar();
      await expect(
        registrar.executar({ ator: admin, ...novo, responsavelId }),
      ).rejects.toMatchObject({ codigo: 'INTERMEDIARIO_INVALIDO' });
      expect((await repositorio.buscarPorId('f1'))?.impedimentos).toEqual([]);
      expect(await trilha.daFicha('f1')).toEqual([]);
    },
  );

  it('intermediário só põe a si como responsável', async () => {
    const { registrar } = await montar();
    await expect(
      registrar.executar({ ator: tecnica, ...novo, responsavelId: 'colega' }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
  });

  it('ficha de outra instituição responde como inexistente, sem registro na trilha', async () => {
    const { registrar, repositorio, trilha } = await montar();
    await expect(registrar.executar({ ator: empaer, ...novo })).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
    expect((await repositorio.buscarPorId('f1'))?.impedimentos).toEqual([]);
    expect(await trilha.daFicha('f1')).toEqual([]);
  });

  it('ficha da fila geral não recebe impedimento: o texto ficaria visível a todas as instituições', async () => {
    const { registrar, repositorio } = await montar();
    for (const ator of [tecnica, admin, empaer]) {
      await expect(registrar.executar({ ator, ...novo, fichaId: 'geral' })).rejects.toMatchObject({
        codigo: 'ACOES_EXIGEM_INSTITUICAO',
        message: expect.stringContaining('registrar impedimentos') as string,
      });
    }
    expect((await repositorio.buscarPorId('geral'))?.impedimentos).toEqual([]);
  });

  it('a recusa do domínio não grava nada', async () => {
    const { registrar, repositorio } = await montar();
    await expect(
      registrar.executar({ ator: tecnica, ...novo, tipo: 'garantia-insuficiente-ou-recusada' }),
    ).rejects.toMatchObject({ codigo: 'ORIGEM_INCOMPATIVEL' });
    expect((await repositorio.buscarPorId('f1'))?.impedimentos).toEqual([]);
  });

  it('múltiplos impedimentos simultâneos na mesma ficha', async () => {
    const { registrar, repositorio } = await montar();
    await registrar.executar({ ator: tecnica, ...novo });
    await registrar.executar({
      ator: tecnica,
      ...novo,
      tipo: 'valor-disponivel-insuficiente',
      origem: 'relato-do-produtor',
    });
    const ids = (await repositorio.buscarPorId('f1'))?.impedimentos.map((i) => i.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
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

  it('só ele ou o administrador registra, altera e muda estado enquanto a ficha é lead', async () => {
    const { registrar, alterar, mudarEstado } = await leadDeColega();
    await expect(
      registrar.executar({ ator: tecnica, ...novo, fichaId: 'lead' }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
    const ficha = await registrar.executar({ ator: admin, ...novo, fichaId: 'lead' });
    const alvo = { ator: tecnica, fichaId: 'lead', impedimentoId: ficha.impedimentos[0]!.id };
    await expect(
      alterar.executar({ ...alvo, mudancas: { proximoPasso: 'x' } }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
    await expect(
      mudarEstado.executar({ ...alvo, estado: 'ativo', origem: 'consultor' }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
  });
});

describe('AlterarImpedimento', () => {
  it('qualquer pessoa da instituição atualiza o próximo passo, sem trocar o responsável', async () => {
    const { alterar, repositorio, impedimentoId } = await comImpedimento('colega');
    await alterar.executar({
      ator: tecnica,
      fichaId: 'f1',
      impedimentoId,
      mudancas: { proximoPasso: 'Aguardar a agência', responsavelId: 'colega' },
    });
    expect((await repositorio.buscarPorId('f1'))?.impedimentos[0]).toMatchObject({
      proximoPasso: 'Aguardar a agência',
      responsavelId: 'colega',
    });
  });

  it('trocar o responsável segue a regra da atribuição', async () => {
    const { alterar, repositorio, impedimentoId } = await comImpedimento();
    const alvo = { fichaId: 'f1', impedimentoId };
    await expect(
      alterar.executar({ ator: tecnica, ...alvo, mudancas: { responsavelId: 'colega' } }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
    await expect(
      alterar.executar({ ator: admin, ...alvo, mudancas: { responsavelId: 'tec-empaer' } }),
    ).rejects.toMatchObject({ codigo: 'INTERMEDIARIO_INVALIDO' });
    await alterar.executar({ ator: admin, ...alvo, mudancas: { responsavelId: ' colega ' } });
    expect((await repositorio.buscarPorId('f1'))?.impedimentos[0]?.responsavelId).toBe('colega');
  });

  it('impedimento ou ficha inexistente e outra instituição', async () => {
    const { alterar, impedimentoId } = await comImpedimento();
    const mudancas = { proximoPasso: 'x' };
    await expect(
      alterar.executar({ ator: tecnica, fichaId: 'f1', impedimentoId: 'x', mudancas }),
    ).rejects.toMatchObject({ codigo: 'IMPEDIMENTO_NAO_ENCONTRADO' });
    await expect(
      alterar.executar({ ator: tecnica, fichaId: 'nao-existe', impedimentoId, mudancas }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
    await expect(
      alterar.executar({ ator: empaer, fichaId: 'f1', impedimentoId, mudancas }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
  });
});

describe('MudarEstadoDoImpedimento', () => {
  it('cenário F: resolve com o retorno da instituição e preserva a avaliação anterior', async () => {
    const { registrar, mudarEstado, repositorio } = await montar();
    const registrada = await registrar.executar({
      ator: tecnica,
      ...novo,
      tipo: 'garantia-insuficiente-ou-recusada',
      origem: 'retorno-da-instituicao',
      justificativa: 'Agência informou que a garantia não basta',
    });
    await mudarEstado.executar({
      ator: admin,
      fichaId: 'f1',
      impedimentoId: registrada.impedimentos[0]!.id,
      estado: 'resolvido',
      origem: 'retorno-da-instituicao',
      justificativa: 'Nova avaliação registrada',
    });
    const salva = (await repositorio.buscarPorId('f1'))!;
    expect(salva.impedimentos[0]).toMatchObject({
      estado: 'resolvido',
      justificativa: 'Agência informou que a garantia não basta',
      fechamento: { por: 'adm-coop', justificativa: 'Nova avaliação registrada' },
    });
    expect(salva.eventos.filter((e) => 'impedimentoId' in e)).toHaveLength(2);
  });

  it('não confere nem altera documento, etapa ou prontidão', async () => {
    const { mudarEstado, repositorio, impedimentoId } = await comImpedimento();
    const antes = (await repositorio.buscarPorId('f1'))!;
    await mudarEstado.executar({
      ator: tecnica,
      fichaId: 'f1',
      impedimentoId,
      estado: 'ativo',
      origem: 'retorno-da-instituicao',
    });
    const depois = (await repositorio.buscarPorId('f1'))!;
    expect(depois.foto().checklist).toEqual(antes.foto().checklist);
    expect(depois.etapa).toBe(antes.etapa);
    expect(depois.situacaoDoChecklist()).toBe(antes.situacaoDoChecklist());
  });

  it('sem justificativa não resolve, e nada é gravado', async () => {
    const { mudarEstado, repositorio, impedimentoId } = await comImpedimento();
    await expect(
      mudarEstado.executar({
        ator: tecnica,
        fichaId: 'f1',
        impedimentoId,
        estado: 'resolvido',
        origem: 'consultor',
      }),
    ).rejects.toMatchObject({ codigo: 'JUSTIFICATIVA_OBRIGATORIA' });
    expect((await repositorio.buscarPorId('f1'))?.impedimentos[0]?.estado).toBe('a-avaliar');
  });

  it('outra instituição e ficha da fila geral não mudam estado', async () => {
    const { mudarEstado, impedimentoId } = await comImpedimento();
    const entrada = { fichaId: 'f1', impedimentoId, estado: 'ativo', origem: 'consultor' } as const;
    await expect(mudarEstado.executar({ ator: empaer, ...entrada })).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
    await expect(
      mudarEstado.executar({ ator: tecnica, ...entrada, fichaId: 'geral' }),
    ).rejects.toMatchObject({ codigo: 'ACOES_EXIGEM_INSTITUICAO' });
  });
});

describe('ConsultarResumoDeImpedimentos', () => {
  it('resume ao lado da prontidão documental e registra a visualização', async () => {
    const { resumo, trilha, impedimentoId } = await comImpedimento();
    expect(await resumo.executar(tecnica, 'f1')).toMatchObject({
      prontidaoDocumental: 'com-a-familia',
      atendimentoImpedido: false,
      abertos: 1,
      impedimentos: [{ id: impedimentoId, tipo: 'garantia-a-avaliar', estado: 'a-avaliar' }],
    });
    expect((await trilha.daFicha('f1')).at(-1)?.acao).toBe('visualizou');
  });

  it('outra instituição não consulta', async () => {
    const { resumo } = await comImpedimento();
    await expect(resumo.executar(empaer, 'f1')).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
  });
});
