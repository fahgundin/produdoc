import { FichaFamilia } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { RelogioFixo, RepositorioDeFichasEmMemoria } from '../testes/dubles';
import { AtribuirFicha, MudarEtapa } from './acompanhamento';
import { ListarFichas } from './consultar-fichas';

const agora = new Date('2026-11-28T12:00:00Z');
const nova = (id: string, telefone: string, origem: 'whatsapp' | 'painel') =>
  FichaFamilia.criar({
    id,
    nomeResponsavel: `Família ${id}`,
    telefone,
    municipio: 'Poconé',
    uf: 'MT',
    origem,
    agora,
  });

const montar = async () => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  await repositorio.salvar(nova('w', '65999990001', 'whatsapp'));
  await repositorio.salvar(nova('p', '65999990002', 'painel'));
  const relogio = new RelogioFixo(new Date('2026-11-29T12:00:00Z'));
  return {
    repositorio,
    mudar: new MudarEtapa(repositorio, relogio),
    atribuir: new AtribuirFicha(repositorio, relogio),
    listar: new ListarFichas(repositorio),
  };
};

describe('MudarEtapa', () => {
  it('persiste a etapa e o evento', async () => {
    const { repositorio, mudar } = await montar();
    await mudar.executar({ fichaId: 'w', etapa: 'em-validacao', autor: 'sistema' });
    const f = await repositorio.buscarPorId('w');
    expect(f?.etapa).toBe('em-validacao');
    expect(f?.eventos.at(-1)).toMatchObject({
      tipo: 'etapa-alterada',
      de: 'em-coleta',
      para: 'em-validacao',
    });
  });

  it('propaga transição inválida do domínio', async () => {
    const { mudar } = await montar();
    await expect(
      mudar.executar({ fichaId: 'w', etapa: 'pronto-para-proposta', autor: 'x' }),
    ).rejects.toMatchObject({
      codigo: 'TRANSICAO_INVALIDA',
    });
  });

  it('falha para ficha inexistente', async () => {
    const { mudar } = await montar();
    await expect(
      mudar.executar({ fichaId: 'nada', etapa: 'encerrado', autor: 'x' }),
    ).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
  });
});

describe('AtribuirFicha', () => {
  it('persiste a atribuição', async () => {
    const { repositorio, atribuir } = await montar();
    await atribuir.executar({
      fichaId: 'w',
      instituicaoId: 'coop-1',
      intermediarioId: 'tec-1',
      autor: 'sistema',
    });
    const f = await repositorio.buscarPorId('w');
    expect([f?.instituicaoId, f?.intermediarioId]).toEqual(['coop-1', 'tec-1']);
  });

  it('falha para ficha inexistente', async () => {
    const { atribuir } = await montar();
    await expect(
      atribuir.executar({ fichaId: 'nada', instituicaoId: 'c', autor: 'x' }),
    ).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
  });
});

describe('fila por etapa e instituição', () => {
  it('filtra por etapa e por instituição', async () => {
    const { listar, atribuir } = await montar();
    await atribuir.executar({ fichaId: 'p', instituicaoId: 'coop-1', autor: 'sistema' });
    expect((await listar.executar({ etapa: 'em-coleta' })).map((f) => f.id)).toEqual(['w']);
    expect((await listar.executar({ instituicaoId: 'coop-1' })).map((f) => f.id)).toEqual(['p']);
  });
});
