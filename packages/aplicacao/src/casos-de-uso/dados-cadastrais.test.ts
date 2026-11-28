import { FichaFamilia, Requisito, type ModeloDeChecklist } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { ATORES } from '../testes/dubles';
import { INSTANTE, cenarioComCatalogo } from '../testes/cenario';
import { ConfirmarDadoCadastral, RegistrarDadoCadastral } from './dados-cadastrais';

const ator = ATORES.tecnicaDaCooperativa;

const montar = async () => {
  const { repositorio, relogio, acesso, catalogo, montador } = await cenarioComCatalogo();
  const f = FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Família f1',
    telefone: '65999990001',
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'whatsapp',
    agora: INSTANTE,
  });
  f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', INSTANTE);
  f.registrarDado('comunidade', 'Bananal', 'audio', INSTANTE);
  await repositorio.salvar(f);
  return {
    repositorio,
    catalogo,
    registrar: new RegistrarDadoCadastral(acesso, relogio, montador),
    confirmar: new ConfirmarDadoCadastral(acesso, relogio, montador),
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

  it('mudar o perfil completa o checklist com os requisitos que passaram a valer (arrendatário)', async () => {
    const { repositorio, catalogo, registrar } = await montar();
    await catalogo.salvar(
      Requisito.criar({
        id: 'contrato-arrendamento',
        nome: 'Contrato de arrendamento',
        nomeSimples: 'o contrato de arrendamento',
        descricao: '',
        camada: 3,
        linkDeReferencia: 'https://www.gov.br/incra/pt-br',
        regras: [{ tiposDePosse: ['arrendada'] }],
        revisadoPor: 'adm-coop',
        agora: INSTANTE,
      }),
    );
    const modelo = (await catalogo.buscarModeloPorId('mt-documentos-basicos')) as ModeloDeChecklist;
    modelo.revisar(
      { requisitoIds: [...modelo.dados.requisitoIds, 'contrato-arrendamento'] },
      'adm-coop',
      INSTANTE,
    );
    await catalogo.salvarModelo(modelo);

    await registrar.executar({ ator, fichaId: 'f1', campo: 'tipoDePosse', valor: 'propria' });
    let ficha = await repositorio.buscarPorId('f1');
    expect(ficha?.checklist.itens).toHaveLength(7);

    await registrar.executar({ ator, fichaId: 'f1', campo: 'tipoDePosse', valor: 'arrendada' });
    ficha = await repositorio.buscarPorId('f1');
    expect(ficha?.checklist.itens).toHaveLength(8);
    expect(ficha?.checklist.item('contrato-arrendamento')?.situacao).toBe('pendente');
    expect(ficha?.checklist.historico.at(-1)).toMatchObject({
      tipo: 'modelo-aplicado',
      autor: 'tec-coop',
      itens: ['contrato-arrendamento'],
    });
  });

  it('confirmar um rascunho do agricultor completa o checklist com o que passou a valer', async () => {
    const { repositorio, catalogo, confirmar } = await montar();
    await catalogo.salvar(
      Requisito.criar({
        id: 'contrato-arrendamento',
        nome: 'Contrato de arrendamento',
        nomeSimples: 'o contrato de arrendamento',
        descricao: '',
        camada: 3,
        linkDeReferencia: 'https://www.gov.br/incra/pt-br',
        regras: [{ tiposDePosse: ['arrendada'] }],
        revisadoPor: 'adm-coop',
        agora: INSTANTE,
      }),
    );
    const modelo = (await catalogo.buscarModeloPorId('mt-documentos-basicos')) as ModeloDeChecklist;
    modelo.revisar({ requisitoIds: ['contrato-arrendamento'] }, 'adm-coop', INSTANTE);
    await catalogo.salvarModelo(modelo);
    const ficha = (await repositorio.buscarPorId('f1'))!;
    ficha.registrarDado('tipoDePosse', 'arrendada', 'audio', INSTANTE);
    await repositorio.salvar(ficha);

    await confirmar.executar({ ator, fichaId: 'f1', campo: 'tipoDePosse' });
    expect(
      (await repositorio.buscarPorId('f1'))?.checklist.item('contrato-arrendamento'),
    ).toBeDefined();
  });

  it('dado que não faz parte do perfil não mexe no checklist', async () => {
    const { repositorio, registrar } = await montar();
    await registrar.executar({ ator, fichaId: 'f1', campo: 'comunidade', valor: 'Bananal' });
    expect((await repositorio.buscarPorId('f1'))?.checklist.itens).toEqual([]);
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
