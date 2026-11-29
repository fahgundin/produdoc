import type { EntradaDeVerificacaoAmbiental } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { cenario, novaFicha } from '../testes/cenario';
import { ATORES, GeradorDeIdSequencial } from '../testes/dubles';
import {
  ConsultarResumoDasAvaliacoesAmbientais,
  ListarAvaliacoesAmbientais,
  RegistrarAvaliacaoAmbiental,
  RegistrarVerificacaoAmbiental,
} from './avaliacoes-ambientais';

const {
  tecnicaDaCooperativa: tecnica,
  adminDaCooperativa: admin,
  tecnicoDaEmpaer: empaer,
} = ATORES;

/** Ficha `f1` da cooperativa, `geral` na fila geral. */
const montar = async () => {
  const base = cenario();
  const daCoop = novaFicha({ id: 'f1', telefone: '65999990001' });
  daCoop.atribuir({ instituicaoId: 'coop-1' }, 'sistema', base.relogio.agora());
  const geral = novaFicha({ id: 'geral', telefone: '65999990002' });
  for (const f of [daCoop, geral]) await base.repositorio.salvar(f);
  const { acesso, relogio } = base;
  return {
    ...base,
    registrar: new RegistrarAvaliacaoAmbiental(acesso, new GeradorDeIdSequencial(), relogio),
    verificar: new RegistrarVerificacaoAmbiental(acesso, relogio),
    listar: new ListarAvaliacoesAmbientais(acesso),
    resumo: new ConsultarResumoDasAvaliacoesAmbientais(acesso),
  };
};

const imovel = { descricao: 'Sítio Exemplo, linha 4' };

const verificacao = (agora: Date): EntradaDeVerificacaoAmbiental => ({
  escopo: 'embargo-ibama',
  origem: 'consulta-automatizada',
  fonte: { nome: 'Base de embargos do Ibama', situacao: 'disponivel' },
  consultadoEm: agora,
  alcance: 'cpf-do-titular',
  resultado: 'sem-pendencia-identificada',
  limitacao: 'Consulta pelo CPF do titular: não identifica o imóvel',
  evidencias: [{ tipo: 'referencia-interna', referencia: 'Checagem da base de 2026-11-20' }],
});

describe('RegistrarAvaliacaoAmbiental', () => {
  it('grava com o usuário da sessão como autor e registra o acesso', async () => {
    const { registrar, repositorio, trilha, relogio } = await montar();
    const a = await registrar.executar({ ator: tecnica, fichaId: 'f1', imovel });
    expect(a).toMatchObject({ imovel, criadoPor: 'tec-coop', criadoEm: relogio.agora() });
    expect((await repositorio.buscarPorId('f1'))?.avaliacoesAmbientais).toEqual([a]);
    expect((await trilha.daFicha('f1')).map((r) => [r.usuarioId, r.acao])).toEqual([
      ['tec-coop', 'alterou'],
    ]);
  });

  it('ficha de outra instituição responde como inexistente, sem trilha', async () => {
    const { registrar, trilha } = await montar();
    await expect(registrar.executar({ ator: empaer, fichaId: 'f1', imovel })).rejects.toMatchObject(
      { codigo: 'FICHA_NAO_ENCONTRADA' },
    );
    expect(await trilha.daFicha('f1')).toEqual([]);
  });

  it('ficha da fila geral não recebe avaliação antes de ser assumida', async () => {
    const { registrar, repositorio } = await montar();
    for (const ator of [tecnica, admin, empaer]) {
      await expect(registrar.executar({ ator, fichaId: 'geral', imovel })).rejects.toMatchObject({
        codigo: 'ACOES_EXIGEM_INSTITUICAO',
        message: expect.stringContaining('avaliação ambiental') as string,
      });
    }
    expect((await repositorio.buscarPorId('geral'))?.avaliacoesAmbientais).toEqual([]);
  });
});

describe('RegistrarVerificacaoAmbiental', () => {
  it('acrescenta versões sem apagar as anteriores e devolve a avaliação atualizada', async () => {
    const { registrar, verificar, repositorio, relogio } = await montar();
    const a = await registrar.executar({ ator: tecnica, fichaId: 'f1', imovel });
    const base = { ator: tecnica, fichaId: 'f1', avaliacaoId: a.id };
    await verificar.executar({ ...base, ...verificacao(relogio.agora()) });
    const { avaliacao, registro } = await verificar.executar({
      ...base,
      ...verificacao(relogio.agora()),
      ator: admin,
      resultado: 'nao-verificado',
      fonte: { nome: 'Base de embargos do Ibama', situacao: 'indisponivel' },
      motivo: 'Base não carregada',
      proximaProvidencia: 'Consultar de novo amanhã',
    });
    expect(registro).toMatchObject({ versao: 2, registradoPor: 'adm-coop' });
    expect(avaliacao.registros.map((r) => r.resultado)).toEqual([
      'sem-pendencia-identificada',
      'nao-verificado',
    ]);
    expect((await repositorio.buscarPorId('f1'))?.avaliacoesAmbientais[0]?.registros).toHaveLength(
      2,
    );
  });

  it('recusa do domínio não grava nada', async () => {
    const { registrar, verificar, repositorio, relogio } = await montar();
    const a = await registrar.executar({ ator: tecnica, fichaId: 'f1', imovel });
    await expect(
      verificar.executar({
        ator: tecnica,
        fichaId: 'f1',
        avaliacaoId: a.id,
        ...verificacao(relogio.agora()),
        origem: 'relato-do-produtor',
      }),
    ).rejects.toMatchObject({ codigo: 'RELATO_NAO_CONCLUI' });
    expect((await repositorio.buscarPorId('f1'))?.avaliacoesAmbientais[0]?.registros).toEqual([]);
  });

  it('outra instituição não registra verificação', async () => {
    const { registrar, verificar, relogio } = await montar();
    const a = await registrar.executar({ ator: tecnica, fichaId: 'f1', imovel });
    await expect(
      verificar.executar({
        ator: empaer,
        fichaId: 'f1',
        avaliacaoId: a.id,
        ...verificacao(relogio.agora()),
      }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
  });
});

describe('ListarAvaliacoesAmbientais e ConsultarResumoDasAvaliacoesAmbientais', () => {
  it('listam e resumem para quem vê a ficha, com trilha de visualização', async () => {
    const { registrar, verificar, listar, resumo, trilha, relogio } = await montar();
    const a = await registrar.executar({ ator: tecnica, fichaId: 'f1', imovel });
    await verificar.executar({
      ator: tecnica,
      fichaId: 'f1',
      avaliacaoId: a.id,
      ...verificacao(relogio.agora()),
    });
    expect((await listar.executar(tecnica, 'f1'))[0]?.registros).toHaveLength(1);
    const [r] = await resumo.executar(admin, 'f1');
    expect(r?.verificacoes[0]).toMatchObject({
      escopo: 'embargo-ibama',
      precisaNovaVerificacao: false,
      atual: { resultado: 'sem-pendencia-identificada', alcance: 'cpf-do-titular' },
    });
    expect((await trilha.daFicha('f1')).map((t) => t.acao)).toEqual([
      'alterou',
      'alterou',
      'visualizou',
      'visualizou',
    ]);
  });

  it('outra instituição não lê', async () => {
    const { listar, resumo } = await montar();
    await expect(listar.executar(empaer, 'f1')).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
    await expect(resumo.executar(empaer, 'f1')).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
  });
});
