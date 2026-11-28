import { describe, expect, it } from 'vitest';
import { ATORES } from '../testes/dubles';
import { INSTANTE, cenario, novaFicha } from '../testes/cenario';
import { ConfirmarDadoCadastral, RegistrarDadoCadastral } from './dados-cadastrais';

const ator = ATORES.tecnicaDaCooperativa;

const montar = async () => {
  const { repositorio, relogio, acesso } = cenario();
  const f = novaFicha({ id: 'f1', telefone: '65999990001', origem: 'whatsapp' });
  f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', INSTANTE);
  f.registrarDado('comunidade', 'Bananal', 'audio', INSTANTE);
  await repositorio.salvar(f);
  return {
    repositorio,
    registrar: new RegistrarDadoCadastral(acesso, relogio),
    confirmar: new ConfirmarDadoCadastral(acesso, relogio),
  };
};

describe('RegistrarDadoCadastral', () => {
  it('pelo painel, o dado já nasce conferido pelo intermediário', async () => {
    const { repositorio, registrar } = await montar();
    await registrar.executar({ ator, fichaId: 'f1', campo: 'areaHectares', valor: 7.5 });
    expect((await repositorio.buscarPorId('f1'))?.dados.campo('areaHectares')).toMatchObject({
      valor: 7.5,
      origem: 'intermediario',
      confirmacao: 'confirmado-pelo-intermediario',
    });
  });

  it('registra na linha do tempo quem informou e quem conferiu, sem o valor', async () => {
    const { repositorio, registrar, confirmar } = await montar();
    await registrar.executar({ ator, fichaId: 'f1', campo: 'areaHectares', valor: 7.5 });
    await confirmar.executar({ ator, fichaId: 'f1', campo: 'comunidade' });
    const eventos = (await repositorio.buscarPorId('f1'))?.eventos.slice(-2);
    expect(eventos).toMatchObject([
      { tipo: 'dado-alterado', autor: 'tec-coop', campo: 'areaHectares', acao: 'registrado' },
      { tipo: 'dado-alterado', autor: 'tec-coop', campo: 'comunidade', acao: 'confirmado' },
    ]);
    expect(JSON.stringify(eventos)).not.toContain('7.5');
  });

  it('recusa valor que não é do tipo do campo', async () => {
    const { registrar } = await montar();
    await expect(
      registrar.executar({ ator, fichaId: 'f1', campo: 'tipoDePosse', valor: 'grilada' as never }),
    ).rejects.toMatchObject({ codigo: 'TIPO_DE_POSSE_INVALIDO' });
  });

  it('falha para ficha inexistente ou de outra instituição', async () => {
    const { registrar } = await montar();
    for (const [a, id] of [
      [ator, 'x'],
      [ATORES.tecnicoDaEmpaer, 'f1'],
    ] as const) {
      await expect(
        registrar.executar({ ator: a, fichaId: id, campo: 'comunidade', valor: 'Bananal' }),
      ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
    }
  });
});

describe('ConfirmarDadoCadastral', () => {
  it('confere o dado que veio do áudio', async () => {
    const { repositorio, confirmar } = await montar();
    await confirmar.executar({ ator, fichaId: 'f1', campo: 'comunidade' });
    expect((await repositorio.buscarPorId('f1'))?.dados.campo('comunidade')?.confirmacao).toBe(
      'confirmado-pelo-intermediario',
    );
  });
});
