import { Usuario, type Papel } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { cenario, novaFicha } from '../testes/cenario';
import { ATORES, RepositorioDeUsuariosEmMemoria } from '../testes/dubles';
import { AtribuirFicha, MudarEtapa } from './acompanhamento';
import { AssumirLead, AtribuirLead, DescartarLead, ListarColegas, ListarLeads } from './leads';

const {
  tecnicaDaCooperativa: tecnica,
  adminDaCooperativa: admin,
  tecnicoDaEmpaer: empaer,
} = ATORES;

/** O relógio do `cenario()` marca 29/11 ao meio-dia. */
const dia = (d: number) => new Date(`2026-11-${d}T12:00:00Z`);

const novoLead = (id: string, telefone: string, virouLeadEm = dia(28)) => {
  const f = novaFicha({ id, telefone, origem: 'whatsapp', agora: dia(20) });
  f.mudarEtapa('em-validacao', 'sistema', dia(20));
  f.mudarEtapa('novo-lead', 'sistema', virouLeadEm);
  return f;
};

describe('ListarLeads', () => {
  it('traz só os leads que o ator pode ver', async () => {
    const { repositorio, relogio } = cenario();
    const daFilaGeral = novoLead('geral', '65999990001');
    const daEmpaer = novoLead('empaer', '65999990002');
    daEmpaer.atribuir({ instituicaoId: 'empaer' }, 'sistema', dia(28));
    const emColeta = novaFicha({ id: 'coleta', telefone: '65999990003', origem: 'whatsapp' });
    const emConferencia = novaFicha({ id: 'painel', telefone: '65999990004' });
    emConferencia.atribuir({ instituicaoId: 'coop-1' }, 'sistema', dia(28));
    for (const f of [daFilaGeral, daEmpaer, emColeta, emConferencia]) await repositorio.salvar(f);

    const listar = new ListarLeads(repositorio, relogio, 3);
    expect((await listar.executar(tecnica)).itens.map((l) => l.ficha.id)).toEqual(['geral']);
    expect((await listar.executar(empaer)).itens.map((l) => l.ficha.id).sort()).toEqual([
      'empaer',
      'geral',
    ]);
  });

  it('põe quem está sem responsável primeiro, do que espera há mais tempo ao mais novo', async () => {
    const { repositorio, relogio } = cenario();
    const comDono = novoLead('com-dono', '65999990001', dia(21));
    comDono.atribuir({ instituicaoId: 'coop-1', intermediarioId: 'tec-coop' }, 'adm-coop', dia(21));
    const recente = novoLead('recente', '65999990002', dia(28));
    const antigo = novoLead('antigo', '65999990003', dia(22));
    for (const f of [comDono, recente, antigo]) await repositorio.salvar(f);

    const { itens, diasParaAlerta } = await new ListarLeads(repositorio, relogio, 3).executar(
      tecnica,
    );
    expect(diasParaAlerta).toBe(3);
    expect(itens.map((l) => [l.ficha.id, l.semResponsavelAlemDoPrazo])).toEqual([
      ['antigo', true],
      ['recente', false],
      ['com-dono', false],
    ]);
    expect(itens[0]!.leadDesde).toEqual(dia(22));
  });
});

describe('AssumirLead', () => {
  it('passa o lead para quem está logado e registra o acesso', async () => {
    const { repositorio, acesso, relogio, trilha } = cenario();
    await repositorio.salvar(novoLead('l1', '65999990001'));

    await new AssumirLead(acesso, relogio).executar(tecnica, 'l1');

    const salva = await repositorio.buscarPorId('l1');
    expect(salva?.etapa).toBe('em-conferencia');
    expect(salva?.instituicaoId).toBe('coop-1');
    expect(salva?.intermediarioId).toBe('tec-coop');
    expect((await trilha.daFicha('l1')).map((r) => r.acao)).toEqual(['alterou']);
  });

  it('não deixa tomar o lead que está com um colega, e não registra a tentativa', async () => {
    const { repositorio, acesso, relogio, trilha } = cenario();
    const f = novoLead('l1', '65999990001');
    f.atribuir({ instituicaoId: 'coop-1', intermediarioId: 'outra' }, 'adm-coop', dia(28));
    await repositorio.salvar(f);

    await expect(new AssumirLead(acesso, relogio).executar(tecnica, 'l1')).rejects.toMatchObject({
      codigo: 'ACESSO_NEGADO',
    });
    expect((await repositorio.buscarPorId('l1'))?.intermediarioId).toBe('outra');
    expect(await trilha.daFicha('l1')).toEqual([]);
  });

  it('o administrador pode assumir o lead que está com um colega', async () => {
    const { repositorio, acesso, relogio } = cenario();
    const f = novoLead('l1', '65999990001');
    f.atribuir({ instituicaoId: 'coop-1', intermediarioId: 'outra' }, 'adm-coop', dia(28));
    await repositorio.salvar(f);

    await new AssumirLead(acesso, relogio).executar(admin, 'l1');
    expect((await repositorio.buscarPorId('l1'))?.intermediarioId).toBe('adm-coop');
  });

  it('quem chega depois recebe LEAD_INDISPONIVEL, sem registro na trilha', async () => {
    const { repositorio, acesso, relogio, trilha } = cenario();
    await repositorio.salvar(novoLead('l1', '65999990001'));
    const assumir = new AssumirLead(acesso, relogio);
    await assumir.executar(tecnica, 'l1');

    await expect(assumir.executar(admin, 'l1')).rejects.toMatchObject({
      codigo: 'LEAD_INDISPONIVEL',
    });
    expect(await trilha.daFicha('l1')).toHaveLength(1);
  });

  it('lead assumido por outra instituição responde como inexistente', async () => {
    const { repositorio, acesso, relogio } = cenario();
    await repositorio.salvar(novoLead('l1', '65999990001'));
    const assumir = new AssumirLead(acesso, relogio);
    await assumir.executar(tecnica, 'l1');

    await expect(assumir.executar(empaer, 'l1')).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
  });
});

describe('DescartarLead', () => {
  it('encerra o lead com o motivo e o autor da sessão', async () => {
    const { repositorio, acesso, relogio } = cenario();
    await repositorio.salvar(novoLead('l1', '65999990001'));

    await new DescartarLead(acesso, relogio).executar(tecnica, 'l1', 'Contato repetido');

    const salva = await repositorio.buscarPorId('l1');
    expect(salva?.etapa).toBe('encerrado');
    expect(salva?.eventos.at(-1)).toMatchObject({
      autor: 'tec-coop',
      observacao: 'Contato repetido',
    });
  });

  it('não deixa descartar o lead que está com um colega', async () => {
    const { repositorio, acesso, relogio } = cenario();
    const f = novoLead('l1', '65999990001');
    f.atribuir({ instituicaoId: 'coop-1', intermediarioId: 'outra' }, 'adm-coop', dia(28));
    await repositorio.salvar(f);

    await expect(
      new DescartarLead(acesso, relogio).executar(tecnica, 'l1', 'x'),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
    expect((await repositorio.buscarPorId('l1'))?.etapa).toBe('novo-lead');
  });

  it('não descarta ficha que já saiu da caixa', async () => {
    const { repositorio, acesso, relogio } = cenario();
    await repositorio.salvar(novoLead('l1', '65999990001'));
    await new AssumirLead(acesso, relogio).executar(tecnica, 'l1');

    await expect(
      new DescartarLead(acesso, relogio).executar(tecnica, 'l1', 'x'),
    ).rejects.toMatchObject({ codigo: 'LEAD_INDISPONIVEL' });
  });
});

/** Usuários da cooperativa e um de fora, para distribuir leads. */
const equipe = async () => {
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  for (const [id, instituicaoId] of [
    ['tec-coop', 'coop-1'],
    ['outra', 'coop-1'],
    ['tec-empaer', 'empaer'],
  ] as const) {
    await usuarios.salvar(
      Usuario.criar({
        id,
        nome: `Pessoa ${id}`,
        email: `${id}@exemplo.org`,
        instituicaoId,
        papel: 'intermediario',
        senhaCifrada: 'x',
      }),
    );
  }
  return usuarios;
};

describe('AtribuirLead', () => {
  it('o administrador passa o lead a um colega, e ele continua na caixa', async () => {
    const { repositorio, acesso, relogio } = cenario();
    await repositorio.salvar(novoLead('l1', '65999990001'));

    await new AtribuirLead(acesso, await equipe(), relogio).executar(admin, 'l1', 'outra');

    const salva = await repositorio.buscarPorId('l1');
    expect(salva?.etapa).toBe('novo-lead');
    expect(salva?.intermediarioId).toBe('outra');
  });

  it.each([
    [tecnica, 'outra', 'ACESSO_NEGADO'],
    [admin, 'tec-empaer', 'INTERMEDIARIO_INVALIDO'],
  ])('recusa quem não pode distribuir ou destino de fora', async (ator, destino, codigo) => {
    const { repositorio, acesso, relogio } = cenario();
    await repositorio.salvar(novoLead('l1', '65999990001'));

    await expect(
      new AtribuirLead(acesso, await equipe(), relogio).executar(ator, 'l1', destino),
    ).rejects.toMatchObject({ codigo });
  });

  it('não mexe em ficha que já saiu da caixa', async () => {
    const { repositorio, acesso, relogio } = cenario();
    await repositorio.salvar(novoLead('l1', '65999990001'));
    await new AssumirLead(acesso, relogio).executar(tecnica, 'l1');

    await expect(
      new AtribuirLead(acesso, await equipe(), relogio).executar(admin, 'l1', 'outra'),
    ).rejects.toMatchObject({ codigo: 'LEAD_INDISPONIVEL' });
    expect((await repositorio.buscarPorId('l1'))?.intermediarioId).toBe('tec-coop');
  });
});

describe('ações ao mesmo tempo sobre o mesmo lead', () => {
  it.each([
    ['colegas', admin],
    ['instituições diferentes', empaer],
  ])('de %s: só uma pessoa assume', async (_, segundo) => {
    const { repositorio, acesso, relogio, trilha } = cenario();
    await repositorio.salvar(novoLead('l1', '65999990001'));
    const assumir = new AssumirLead(acesso, relogio);

    const resultados = await Promise.allSettled([
      assumir.executar(tecnica, 'l1'),
      assumir.executar(segundo, 'l1'),
    ]);

    expect(resultados.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(resultados.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { codigo: 'LEAD_INDISPONIVEL' },
    });
    expect(await trilha.daFicha('l1')).toHaveLength(1);
  });

  it('distribuir e assumir juntos: só um vale, sem apagar o responsável do outro', async () => {
    const { repositorio, acesso, relogio } = cenario();
    await repositorio.salvar(novoLead('l1', '65999990001'));

    const resultados = await Promise.allSettled([
      new AssumirLead(acesso, relogio).executar(tecnica, 'l1'),
      new AtribuirLead(acesso, await equipe(), relogio).executar(admin, 'l1', 'outra'),
    ]);

    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('assumir e descartar juntos: só um vale', async () => {
    const { repositorio, acesso, relogio } = cenario();
    await repositorio.salvar(novoLead('l1', '65999990001'));

    const resultados = await Promise.allSettled([
      new AssumirLead(acesso, relogio).executar(tecnica, 'l1'),
      new DescartarLead(acesso, relogio).executar(admin, 'l1', 'x'),
    ]);

    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });
});

describe('lead de um colega pelas rotas de acompanhamento', () => {
  const comDono = async () => {
    const c = cenario();
    const f = novoLead('l1', '65999990001');
    f.atribuir({ instituicaoId: 'coop-1', intermediarioId: 'outra' }, 'adm-coop', dia(28));
    await c.repositorio.salvar(f);
    return c;
  };

  it('a técnica não toma o lead atribuindo a si', async () => {
    const { repositorio, acesso, relogio, trilha } = await comDono();
    await expect(
      new AtribuirFicha(acesso, await equipe(), relogio).executar({ ator: tecnica, fichaId: 'l1' }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
    expect((await repositorio.buscarPorId('l1'))?.intermediarioId).toBe('outra');
    expect(await trilha.daFicha('l1')).toEqual([]);
  });

  it('a técnica não encerra o lead mudando a etapa', async () => {
    const { repositorio, acesso, relogio } = await comDono();
    await expect(
      new MudarEtapa(acesso, relogio).executar({
        ator: tecnica,
        fichaId: 'l1',
        etapa: 'encerrado',
        observacao: 'x',
      }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
    expect((await repositorio.buscarPorId('l1'))?.etapa).toBe('novo-lead');
  });

  it('o administrador continua podendo', async () => {
    const { acesso, relogio } = await comDono();
    await expect(
      new MudarEtapa(acesso, relogio).executar({
        ator: admin,
        fichaId: 'l1',
        etapa: 'em-conferencia',
      }),
    ).resolves.toMatchObject({ etapa: 'em-conferencia' });
  });
});

describe('ListarColegas', () => {
  it('traz só os usuários ativos da instituição de quem está logado', async () => {
    const usuarios = new RepositorioDeUsuariosEmMemoria();
    const criar = (id: string, instituicaoId: string, papel: Papel = 'intermediario') =>
      Usuario.criar({
        id,
        nome: `Pessoa ${id}`,
        email: `${id}@exemplo.org`,
        instituicaoId,
        papel,
        senhaCifrada: 'x',
      });
    const inativa = criar('inativa', 'coop-1');
    inativa.desativar();
    for (const u of [criar('b', 'coop-1'), criar('a', 'coop-1'), inativa, criar('c', 'empaer')]) {
      await usuarios.salvar(u);
    }

    const colegas = await new ListarColegas(usuarios).executar(tecnica);
    expect(colegas.map((u) => u.id)).toEqual(['a', 'b']);
  });
});
