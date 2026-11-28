import { Requisito } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { ATORES, GeradorDeIdSequencial, RepositorioDeRequisitosEmMemoria } from '../testes/dubles';
import { INSTANTE, catalogoComSeed, cenario } from '../testes/cenario';
import {
  AlterarSituacaoDoModelo,
  AlterarSituacaoDoRequisito,
  CadastrarModelo,
  CadastrarRequisito,
  ConsultarModelo,
  ConsultarRequisito,
  ListarModelos,
  ListarRequisitos,
  RevisarModelo,
  RevisarRequisito,
  type EntradaCadastrarRequisito,
} from './catalogo';

const admin = ATORES.adminDaCooperativa;
const tecnica = ATORES.tecnicaDaCooperativa;

const montar = async () => {
  const { relogio } = cenario();
  const catalogo = await catalogoComSeed();
  const ids = new GeradorDeIdSequencial();
  return {
    catalogo,
    cadastrar: new CadastrarRequisito(catalogo, ids, relogio),
    revisar: new RevisarRequisito(catalogo, relogio),
    situacao: new AlterarSituacaoDoRequisito(catalogo, relogio),
    listar: new ListarRequisitos(catalogo),
    consultar: new ConsultarRequisito(catalogo),
    cadastrarModelo: new CadastrarModelo(catalogo, ids, relogio),
    revisarModelo: new RevisarModelo(catalogo, relogio),
    situacaoModelo: new AlterarSituacaoDoModelo(catalogo, relogio),
    listarModelos: new ListarModelos(catalogo),
    consultarModelo: new ConsultarModelo(catalogo),
  };
};

const entrada = (extra: Partial<EntradaCadastrarRequisito> = {}): EntradaCadastrarRequisito => ({
  ator: admin,
  nome: 'Anuência do proprietário',
  nomeSimples: 'a autorização do dono da terra',
  descricao: 'Carta do dono autorizando o crédito.',
  camada: 3,
  orgaoEmissor: 'Proprietário',
  linkDeReferencia: 'https://www.gov.br/incra/pt-br',
  regras: [{ tiposDePosse: ['arrendada'] }],
  ...extra,
});

describe('catálogo de requisitos', () => {
  it('administrador cadastra: id gerado, revisor e data de revisão do ator', async () => {
    const { cadastrar, catalogo } = await montar();
    const r = await cadastrar.executar(entrada());
    expect(r).toMatchObject({ id: 'ficha-1', revisadoPor: 'adm-coop', situacao: 'ativo' });
    expect((await catalogo.buscarPorId('ficha-1'))?.dados.regras).toEqual([
      { tiposDePosse: ['arrendada'] },
    ]);
  });

  it('requisito sem link de referência é recusado e nada é salvo', async () => {
    const { cadastrar, catalogo } = await montar();
    await expect(cadastrar.executar(entrada({ linkDeReferencia: '' }))).rejects.toMatchObject({
      codigo: 'LINK_DE_REFERENCIA_OBRIGATORIO',
    });
    expect(await catalogo.buscarPorId('ficha-1')).toBeUndefined();
  });

  it('só o administrador cadastra, revisa e muda a situação (catálogo é global)', async () => {
    const { cadastrar, revisar, situacao } = await montar();
    const negado = { codigo: 'ACESSO_NEGADO' };
    await expect(cadastrar.executar(entrada({ ator: tecnica }))).rejects.toMatchObject(negado);
    await expect(
      revisar.executar({ ator: tecnica, id: 'cpf', mudancas: { nome: 'x' } }),
    ).rejects.toMatchObject(negado);
    await expect(
      situacao.executar({ ator: tecnica, id: 'cpf', situacao: 'inativo' }),
    ).rejects.toMatchObject(negado);
  });

  it('revisar registra quem e quando; inativar tira dos checklists novos', async () => {
    const { revisar, situacao, catalogo } = await montar();
    await revisar.executar({
      ator: admin,
      id: 'cpf',
      mudancas: { linkDeReferencia: 'https://www.gov.br/receitafederal/pt-br' },
    });
    await situacao.executar({ ator: admin, id: 'car', situacao: 'inativo' });
    const cpf = await catalogo.buscarPorId('cpf');
    expect(cpf).toMatchObject({ revisadoPor: 'adm-coop' });
    expect(cpf?.revisadoEm).not.toEqual(INSTANTE);
    expect((await catalogo.listar({ situacao: 'inativo' })).map((r) => r.id)).toEqual(['car']);
  });

  it('lista com filtro por camada e situação; consulta falha para id inexistente', async () => {
    const { listar, consultar } = await montar();
    expect((await listar.executar()).map((r) => r.id)).toHaveLength(7);
    expect((await listar.executar({ camada: 4 })).map((r) => r.id)).toEqual([
      'car',
      'consulta-embargo',
    ]);
    expect((await consultar.executar('cpf')).id).toBe('cpf');
    await expect(consultar.executar('nao-existe')).rejects.toMatchObject({
      codigo: 'REQUISITO_NAO_ENCONTRADO',
    });
  });

  it('revisar ou inativar requisito inexistente → REQUISITO_NAO_ENCONTRADO', async () => {
    const { revisar, situacao } = await montar();
    await expect(
      revisar.executar({ ator: admin, id: 'x', mudancas: { nome: 'y' } }),
    ).rejects.toMatchObject({ codigo: 'REQUISITO_NAO_ENCONTRADO' });
    await expect(
      situacao.executar({ ator: admin, id: 'x', situacao: 'inativo' }),
    ).rejects.toMatchObject({ codigo: 'REQUISITO_NAO_ENCONTRADO' });
  });
});

describe('catálogo de modelos de checklist', () => {
  const modelo = {
    nome: 'Pronaf custeio — MT',
    descricao: '',
    uf: 'MT',
    linhaDeCredito: 'pronaf-custeio',
  };

  it('cadastra um modelo que agrupa requisitos existentes, na ordem informada', async () => {
    const { cadastrarModelo, catalogo } = await montar();
    const m = await cadastrarModelo.executar({
      ator: admin,
      ...modelo,
      requisitoIds: ['car', 'cpf'],
    });
    expect(m.dados.requisitoIds).toEqual(['car', 'cpf']);
    expect((await catalogo.buscarModeloPorId(m.id))?.revisadoPor).toBe('adm-coop');
  });

  it('recusa modelo com requisito que não está no catálogo', async () => {
    const { cadastrarModelo, revisarModelo, catalogo } = await montar();
    await expect(
      cadastrarModelo.executar({ ator: admin, ...modelo, requisitoIds: ['cpf', 'fantasma'] }),
    ).rejects.toMatchObject({
      codigo: 'REQUISITO_NAO_ENCONTRADO',
      message: expect.stringContaining('fantasma') as string,
    });
    await expect(
      revisarModelo.executar({
        ator: admin,
        id: 'mt-documentos-basicos',
        mudancas: { requisitoIds: ['fantasma'] },
      }),
    ).rejects.toMatchObject({ codigo: 'REQUISITO_NAO_ENCONTRADO' });
    expect((await catalogo.listarModelos()).map((m) => m.id)).toEqual(['mt-documentos-basicos']);
  });

  it('só o administrador mexe em modelos', async () => {
    const { cadastrarModelo, revisarModelo, situacaoModelo } = await montar();
    const negado = { codigo: 'ACESSO_NEGADO' };
    await expect(
      cadastrarModelo.executar({ ator: tecnica, ...modelo, requisitoIds: ['cpf'] }),
    ).rejects.toMatchObject(negado);
    await expect(
      revisarModelo.executar({ ator: tecnica, id: 'mt-documentos-basicos', mudancas: {} }),
    ).rejects.toMatchObject(negado);
    await expect(
      situacaoModelo.executar({ ator: tecnica, id: 'mt-documentos-basicos', situacao: 'inativo' }),
    ).rejects.toMatchObject(negado);
  });

  it('revisa, inativa, lista (filtro por UF e situação) e consulta', async () => {
    const { revisarModelo, situacaoModelo, listarModelos, consultarModelo } = await montar();
    await revisarModelo.executar({
      ator: admin,
      id: 'mt-documentos-basicos',
      mudancas: { nome: 'Básico MT 2027', requisitoIds: ['cpf', 'identidade'] },
    });
    expect((await consultarModelo.executar('mt-documentos-basicos')).dados).toMatchObject({
      nome: 'Básico MT 2027',
      requisitoIds: ['cpf', 'identidade'],
    });
    await situacaoModelo.executar({
      ator: admin,
      id: 'mt-documentos-basicos',
      situacao: 'inativo',
    });
    expect(await listarModelos.executar({ situacao: 'ativo' })).toEqual([]);
    expect(await listarModelos.executar({ uf: 'mt' })).toHaveLength(1);
    expect(await listarModelos.executar({ uf: 'PA' })).toEqual([]);
  });

  it('modelo inexistente → MODELO_NAO_ENCONTRADO', async () => {
    const { revisarModelo, situacaoModelo, consultarModelo } = await montar();
    const codigo = { codigo: 'MODELO_NAO_ENCONTRADO' };
    await expect(consultarModelo.executar('x')).rejects.toMatchObject(codigo);
    await expect(
      revisarModelo.executar({ ator: admin, id: 'x', mudancas: {} }),
    ).rejects.toMatchObject(codigo);
    await expect(
      situacaoModelo.executar({ ator: admin, id: 'x', situacao: 'inativo' }),
    ).rejects.toMatchObject(codigo);
  });
});

describe('RepositorioDeRequisitosEmMemoria (dublê da porta)', () => {
  const requisito = () =>
    Requisito.criar({
      id: 'a',
      nome: 'A',
      nomeSimples: 'a',
      descricao: '',
      camada: 1,
      linkDeReferencia: 'https://exemplo.org/a',
      regras: [{ ufs: ['MT'] }],
      revisadoPor: 'adm',
      agora: INSTANTE,
    });

  it('devolve cópias: mudar o que foi buscado não altera o que está guardado', async () => {
    const repo = new RepositorioDeRequisitosEmMemoria();
    await repo.salvar(requisito());
    const lido = await repo.buscarPorId('a');
    lido?.alterarSituacao('inativo', 'x', INSTANTE);
    expect((await repo.buscarPorId('a'))?.ativo).toBe(true);
  });

  it('buscarPorIds devolve só os que existem, na ordem pedida', async () => {
    const repo = new RepositorioDeRequisitosEmMemoria();
    await repo.salvar(requisito());
    expect((await repo.buscarPorIds(['z', 'a'])).map((r) => r.id)).toEqual(['a']);
  });
});
