import { Instituicao } from '@produdoc/dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { conectarPostgres, migrar } from '../src/adaptadores/saida/postgres';
import { contratoDasCaixas } from './contratos-das-caixas';
import { contratoDaPersistencia } from './contratos-das-portas';

/**
 * Roda a mesma bateria das portas contra um PostgreSQL de verdade.
 * Defina PRODUDOC_TESTE_PG (ver docs/persistencia.md). No CI ela é obrigatória.
 * ATENÇÃO: os testes apagam as tabelas desse banco. Use um banco só de teste.
 */
const url = process.env.PRODUDOC_TESTE_PG;
if (process.env.CI && !url) {
  throw new Error(
    'PRODUDOC_TESTE_PG é obrigatório no CI: a persistência não pode passar sem ser testada',
  );
}

describe.skipIf(!url)('PostgreSQL', () => {
  let conexao: Awaited<ReturnType<typeof conectarPostgres>>;

  beforeAll(async () => {
    conexao = await conectarPostgres(url!);
  });
  afterAll(async () => {
    await conexao?.fechar();
  });

  contratoDaPersistencia('PostgreSQL', async () => {
    await conexao.pool.query(
      'truncate fichas, usuarios, acessos_a_fichas, orientacoes_de_regularizacao, unidades_de_atendimento, requisitos, modelos_de_checklist, instituicoes restart identity',
    );
    return {
      fichas: conexao.repositorio,
      catalogo: conexao.requisitos,
      instituicoes: conexao.instituicoes,
      unidades: conexao.unidades,
      usuarios: conexao.usuarios,
      trilha: conexao.trilha,
    };
  });

  contratoDasCaixas('PostgreSQL', async () => {
    await conexao.pool.query('truncate entradas_do_whatsapp, respostas_do_whatsapp');
    return { entrada: conexao.caixaDeEntrada, saida: conexao.caixaDeSaida };
  });

  it('migrations são idempotentes: rodar de novo não aplica nada', async () => {
    expect(await migrar(conexao.pool)).toEqual([]);
    const { rows } = await conexao.pool.query('select versao from migracoes order by versao');
    expect(rows.map((r: { versao: string }) => r.versao)).toEqual([
      '0001_inicial',
      '0002_caixas_do_whatsapp',

      '0003_catalogo_de_requisitos',
      '0004_instituicoes',
      '0005_orientacoes_de_regularizacao',
      '0006_unidades_de_atendimento',
    ]);
  });

  it('código de convite é único também no banco (#27)', async () => {
    await conexao.pool.query('truncate instituicoes');
    const dados = {
      nome: 'Coop',
      tipo: 'ater' as const,
      municipios: [],
      apelidos: [],
      intermediarios: [],
    };
    const t = new Date('2026-11-29T12:00:00Z');
    await conexao.instituicoes.salvar(Instituicao.criar('a', dados, 'PD-MESMO1', t));
    await expect(
      conexao.instituicoes.salvar(Instituicao.criar('b', dados, 'PD-MESMO1', t)),
    ).rejects.toThrow();
  });

  it('telefone é único também no banco', async () => {
    await conexao.pool.query('truncate fichas');
    const inserir = (id: string) =>
      conexao.pool.query(
        `insert into fichas (id, telefone, uf, municipio, etapa, documento, criada_em, atualizada_em)
         values ($1, '5565999990001', 'MT', 'Poconé', 'em-coleta', '{}', now(), now())`,
        [id],
      );
    await inserir('a');
    await expect(inserir('b')).rejects.toThrow(/duplicate key|unique/i);
  });
});
