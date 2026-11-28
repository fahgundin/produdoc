import { FichaFamilia } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { RelogioFixo, RepositorioDeFichasEmMemoria } from '../testes/dubles';
import { ConfirmarDadoCadastral, RegistrarDadoCadastral } from './dados-cadastrais';

const montar = async () => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  await repositorio.salvar(
    FichaFamilia.criar({
      id: 'f1',
      nomeResponsavel: 'Ana Exemplo',
      telefone: '65999990001',
      municipio: 'Poconé',
      uf: 'MT',
      origem: 'whatsapp',
      agora: new Date('2026-11-28T12:00:00Z'),
    }),
  );
  const relogio = new RelogioFixo(new Date('2026-11-29T12:00:00Z'));
  return {
    repositorio,
    registrar: new RegistrarDadoCadastral(repositorio, relogio),
    confirmar: new ConfirmarDadoCadastral(repositorio, relogio),
  };
};

describe('RegistrarDadoCadastral', () => {
  it('persiste o dado com a origem informada', async () => {
    const { repositorio, registrar } = await montar();
    await registrar.executar({ fichaId: 'f1', campo: 'areaHectares', valor: 7.5, origem: 'audio' });
    expect((await repositorio.buscarPorId('f1'))?.dados.campo('areaHectares')).toMatchObject({
      valor: 7.5,
      origem: 'audio',
      confirmacao: 'rascunho',
    });
  });

  it('recusa valor que não é do tipo do campo', async () => {
    const { registrar } = await montar();
    await expect(
      registrar.executar({
        fichaId: 'f1',
        campo: 'tipoDePosse',
        valor: 'grilada' as never,
        origem: 'texto',
      }),
    ).rejects.toMatchObject({ codigo: 'TIPO_DE_POSSE_INVALIDO' });
  });

  it('falha para ficha inexistente', async () => {
    const { registrar } = await montar();
    await expect(
      registrar.executar({ fichaId: 'x', campo: 'comunidade', valor: 'Bananal', origem: 'texto' }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
  });
});

describe('ConfirmarDadoCadastral', () => {
  it('confirma e persiste', async () => {
    const { repositorio, registrar, confirmar } = await montar();
    await registrar.executar({
      fichaId: 'f1',
      campo: 'comunidade',
      valor: 'Bananal',
      origem: 'audio',
    });
    await confirmar.executar({ fichaId: 'f1', campo: 'comunidade', por: 'intermediario' });
    expect((await repositorio.buscarPorId('f1'))?.dados.campo('comunidade')?.confirmacao).toBe(
      'confirmado-pelo-intermediario',
    );
  });

  it('falha para ficha inexistente', async () => {
    const { confirmar } = await montar();
    await expect(
      confirmar.executar({ fichaId: 'x', campo: 'comunidade', por: 'intermediario' }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
  });
});
