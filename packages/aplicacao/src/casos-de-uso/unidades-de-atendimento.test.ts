import { FichaFamilia, type DadosDaUnidade } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import {
  ATORES,
  BuscaDeUnidadesFalsa,
  GeradorDeIdSequencial,
  ReferenciaDeMunicipiosFixa,
  RepositorioDeUnidadesEmMemoria,
} from '../testes/dubles';
import { cenarioComCatalogo, novaFicha } from '../testes/cenario';
import type { UnidadeEncontrada } from '../portas/busca-de-unidades';
import {
  AtualizarUnidade,
  BuscarUnidadesExternas,
  CadastrarUnidade,
  ConsultarUnidade,
  IndicadorDeUnidades,
  IndicarUnidadesParaPendencia,
  ListarUnidades,
  PublicarUnidade,
  RetirarUnidade,
} from './unidades-de-atendimento';

const admin = ATORES.adminDaCooperativa;
const tecnica = ATORES.tecnicaDaCooperativa;

/** Dados fictícios: unidade real só entra com fonte e verificação humana. */
const dados = (extra: Partial<DadosDaUnidade> = {}): DadosDaUnidade => ({
  nome: 'Escritório de teste',
  instituicao: 'Órgão de teste',
  servicos: [{ requisitoId: 'caf', descricao: 'Emissão do CAF' }],
  municipiosAtendidos: ['Poconé'],
  endereco: { logradouro: 'Rua de teste, 1', municipio: 'Poconé' },
  contatos: [{ tipo: 'telefone', valor: '(65) 0000-0000' }],
  atendimentoRemoto: false,
  fonte: 'https://www.gov.br/',
  ...extra,
});

const encontrada = (extra: Partial<UnidadeEncontrada> = {}): UnidadeEncontrada => {
  const { nome, instituicao, municipiosAtendidos, endereco, contatos, atendimentoRemoto, fonte } =
    dados();
  return {
    nome,
    instituicao,
    servico: 'CAF',
    municipiosAtendidos,
    endereco,
    contatos,
    atendimentoRemoto,
    fonte,
    ...extra,
  };
};

const SEDE_DE_POCONE = {
  latitude: -16.266,
  longitude: -56.6261,
  descricao: 'sede municipal de Poconé',
  fonte: 'https://exemplo.org/sedes',
};

const montar = async (busca = new BuscaDeUnidadesFalsa()) => {
  const base = await cenarioComCatalogo();
  const { catalogo, relogio, acesso, repositorio } = base;
  const unidades = new RepositorioDeUnidadesEmMemoria();
  const ids = new GeradorDeIdSequencial();
  const indicador = new IndicadorDeUnidades(
    unidades,
    new ReferenciaDeMunicipiosFixa({ Poconé: SEDE_DE_POCONE }),
  );
  return {
    ...base,
    unidades,
    busca,
    cadastrar: new CadastrarUnidade(unidades, catalogo, ids, relogio),
    atualizar: new AtualizarUnidade(unidades, catalogo, relogio),
    publicar: new PublicarUnidade(unidades, relogio),
    retirar: new RetirarUnidade(unidades, relogio),
    listar: new ListarUnidades(unidades),
    consultar: new ConsultarUnidade(unidades),
    buscar: new BuscarUnidadesExternas(busca, unidades, catalogo, ids, relogio),
    indicar: new IndicarUnidadesParaPendencia(acesso, indicador),
    indicador,
    salvarFicha: async (ficha: FichaFamilia = novaFicha({ id: 'f1', telefone: '65999990001' })) => {
      ficha.atribuir({ instituicaoId: 'coop-1' }, 'sistema', relogio.agora());
      await repositorio.salvar(ficha);
      return ficha;
    },
  };
};

describe('cadastro das unidades de atendimento', () => {
  it('administrador cadastra a verificar, publica e retira; quem verificou fica registrado', async () => {
    const { cadastrar, publicar, retirar, consultar, listar, relogio } = await montar();
    const u = await cadastrar.executar({ ator: admin, dados: dados() });
    expect(u.situacao).toBe('a-verificar');
    expect(u.foto().origem).toEqual({ tipo: 'cadastro', por: 'adm-coop' });
    await publicar.executar({ ator: admin, id: u.id });
    expect((await consultar.executar(u.id)).foto().verificacao).toEqual({
      por: 'adm-coop',
      em: relogio.agora(),
    });
    expect((await listar.executar({ situacao: 'publicada' })).map((x) => x.id)).toEqual([u.id]);
    await retirar.executar({ ator: admin, id: u.id, motivo: 'Fechou' });
    expect(await listar.executar({ situacao: 'publicada' })).toEqual([]);
    expect(await listar.executar({ requisitoId: 'caf' })).toHaveLength(1);
    expect(await listar.executar({ requisitoId: 'car' })).toEqual([]);
  });

  it('atualizar volta a unidade a verificar', async () => {
    const { cadastrar, publicar, atualizar } = await montar();
    const u = await cadastrar.executar({ ator: admin, dados: dados() });
    await publicar.executar({ ator: admin, id: u.id });
    const nova = await atualizar.executar({
      ator: admin,
      id: u.id,
      dados: dados({ agendamento: 'Por telefone' }),
    });
    expect(nova.situacao).toBe('a-verificar');
    expect(nova.dados.agendamento).toBe('Por telefone');
  });

  it('só o administrador escreve; requisito e unidade precisam existir', async () => {
    const { cadastrar, publicar, atualizar, retirar, consultar } = await montar();
    await expect(cadastrar.executar({ ator: tecnica, dados: dados() })).rejects.toMatchObject({
      codigo: 'ACESSO_NEGADO',
    });
    await expect(
      cadastrar.executar({
        ator: admin,
        dados: dados({ servicos: [{ requisitoId: 'nada', descricao: 'x' }] }),
      }),
    ).rejects.toMatchObject({ codigo: 'REQUISITO_NAO_ENCONTRADO' });
    const u = await cadastrar.executar({ ator: admin, dados: dados() });
    await expect(publicar.executar({ ator: tecnica, id: u.id })).rejects.toMatchObject({
      codigo: 'ACESSO_NEGADO',
    });
    await expect(
      atualizar.executar({
        ator: admin,
        id: u.id,
        dados: dados({ servicos: [{ requisitoId: 'nada', descricao: 'x' }] }),
      }),
    ).rejects.toMatchObject({ codigo: 'REQUISITO_NAO_ENCONTRADO' });
    expect((await consultar.executar(u.id)).situacao).toBe('a-verificar');
    for (const caso of [
      publicar.executar({ ator: admin, id: 'nada' }),
      retirar.executar({ ator: admin, id: 'nada', motivo: 'x' }),
      atualizar.executar({ ator: admin, id: 'nada', dados: dados() }),
      consultar.executar('nada'),
    ]) {
      await expect(caso).rejects.toMatchObject({ codigo: 'UNIDADE_NAO_ENCONTRADA' });
    }
  });
});

describe('busca de unidades em fonte externa', () => {
  it('guarda o que veio como a verificar, com origem e data, sem repetir nem aceitar inválido', async () => {
    const busca = new BuscaDeUnidadesFalsa([
      encontrada({ nome: 'Nova unidade' }),
      encontrada({ nome: 'escritorio de teste' }),
      encontrada({ nome: 'Sem fonte', fonte: '' }),
      encontrada({ nome: 'Nova unidade' }),
    ]);
    const { cadastrar, buscar, listar, relogio } = await montar(busca);
    await cadastrar.executar({ ator: admin, dados: dados() });
    const r = await buscar.executar({ ator: admin, requisitoId: 'caf', municipio: 'pocone' });
    expect(busca.pedidos).toEqual([
      { requisitoId: 'caf', servico: expect.any(String), municipio: 'Poconé' },
    ]);
    expect(r).toMatchObject({
      tipo: 'concluida',
      provedor: 'provedor de teste',
      consultadaEm: relogio.agora(),
      repetidas: 2,
      invalidas: 1,
    });
    const novas = r.tipo === 'concluida' ? r.novas : [];
    expect(novas).toHaveLength(1);
    expect(novas[0]!.situacao).toBe('a-verificar');
    expect(novas[0]!.foto().origem).toEqual({
      tipo: 'busca-externa',
      provedor: 'provedor de teste',
      consultadaEm: relogio.agora(),
    });
    expect(novas[0]!.dados.servicos).toEqual([{ requisitoId: 'caf', descricao: 'CAF' }]);
    expect(await listar.executar()).toHaveLength(2);
    expect(await listar.executar({ situacao: 'publicada' })).toEqual([]);
  });

  it('fonte indisponível não muda o catálogo revisado', async () => {
    const { cadastrar, publicar, buscar, listar } = await montar(
      new BuscaDeUnidadesFalsa(new Error('fora do ar')),
    );
    const u = await cadastrar.executar({ ator: admin, dados: dados() });
    await publicar.executar({ ator: admin, id: u.id });
    const antes = (await listar.executar()).map((x) => x.foto());
    expect(await buscar.executar({ ator: admin, requisitoId: 'caf', municipio: 'Poconé' })).toEqual(
      { tipo: 'indisponivel', provedor: 'provedor de teste' },
    );
    expect((await listar.executar()).map((x) => x.foto())).toEqual(antes);
  });

  it('sem provedor, não consulta nada', async () => {
    const busca = new BuscaDeUnidadesFalsa([encontrada()], null);
    const { buscar } = await montar(busca);
    expect(await buscar.executar({ ator: admin, requisitoId: 'caf', municipio: 'Poconé' })).toEqual(
      { tipo: 'nao-configurada' },
    );
    expect(busca.pedidos).toEqual([]);
  });

  it('só o administrador; requisito do catálogo e município de MT', async () => {
    const { buscar } = await montar();
    await expect(
      buscar.executar({ ator: tecnica, requisitoId: 'caf', municipio: 'Poconé' }),
    ).rejects.toMatchObject({ codigo: 'ACESSO_NEGADO' });
    await expect(
      buscar.executar({ ator: admin, requisitoId: 'nada', municipio: 'Poconé' }),
    ).rejects.toMatchObject({ codigo: 'REQUISITO_NAO_ENCONTRADO' });
    await expect(
      buscar.executar({ ator: admin, requisitoId: 'caf', municipio: 'Goiânia' }),
    ).rejects.toMatchObject({ codigo: 'MUNICIPIO_INVALIDO' });
  });

  it('erro que não é de dados inválidos não é engolido', async () => {
    const { buscar, unidades } = await montar(new BuscaDeUnidadesFalsa([encontrada()]));
    unidades.salvar = () => Promise.reject(new Error('banco fora'));
    await expect(
      buscar.executar({ ator: admin, requisitoId: 'caf', municipio: 'Poconé' }),
    ).rejects.toThrow('banco fora');
  });
});

describe('indicar unidades para a pendência de uma ficha', () => {
  const publicarUnidade = async (
    m: Awaited<ReturnType<typeof montar>>,
    extra: Partial<DadosDaUnidade> = {},
  ) => {
    const u = await m.cadastrar.executar({ ator: admin, dados: dados(extra) });
    await m.publicar.executar({ ator: admin, id: u.id });
    return u;
  };

  it('indica a unidade publicada do município confirmado, com a distância à sede', async () => {
    const m = await montar();
    await m.salvarFicha();
    const u = await publicarUnidade(m, {
      coordenadas: { latitude: -16.25, longitude: -56.62 },
    });
    await m.cadastrar.executar({ ator: admin, dados: dados({ nome: 'Não verificada' }) });
    const r = await m.indicar.executar({ ator: tecnica, fichaId: 'f1', itemId: 'caf' });
    expect(r).toMatchObject({
      requisitoId: 'caf',
      tipo: 'unidades',
      municipio: 'Poconé',
      haOpcaoLocal: true,
      proximidade: 'calculada',
      referencia: { descricao: 'sede municipal de Poconé' },
    });
    expect(r.tipo === 'unidades' && r.opcoes.map((o) => [o.unidade.id, o.distancia?.km])).toEqual([
      [u.id, 2],
    ]);
    expect(m.trilha.registros.at(-1)).toMatchObject({ fichaId: 'f1', acao: 'visualizou' });
  });

  it('município dito pelo agricultor (não confirmado) ou ausente pede esclarecimento', async () => {
    const m = await montar();
    await publicarUnidade(m);
    const ficha = FichaFamilia.criar({
      id: 'f2',
      nomeResponsavel: 'Família f2',
      telefone: '65999990002',
      municipio: '',
      uf: 'MT',
      origem: 'whatsapp',
      agora: m.relogio.agora(),
    });
    expect(await m.indicador.indicar(ficha, 'caf')).toEqual({
      tipo: 'municipio-necessario',
      motivo: 'ausente',
    });
    ficha.informarMunicipio('Poconé', 'audio', m.relogio.agora());
    expect(await m.indicador.indicar(ficha, 'caf')).toEqual({
      tipo: 'municipio-necessario',
      motivo: 'nao-confirmado',
    });
  });

  it('sem referência do município, não calcula proximidade', async () => {
    const m = await montar();
    await publicarUnidade(m, {
      municipiosAtendidos: ['Cuiabá'],
      endereco: { logradouro: 'Rua', municipio: 'Cuiabá' },
      coordenadas: { latitude: -15.6, longitude: -56.1 },
    });
    const ficha = novaFicha({ id: 'f3', telefone: '65999990003', municipio: 'Cuiabá' });
    expect(await m.indicador.indicar(ficha, 'caf')).toMatchObject({
      tipo: 'unidades',
      haOpcaoLocal: true,
      proximidade: 'nao-calculada',
    });
  });

  it('item avulso não tem unidade; item inexistente e ficha invisível dão erro', async () => {
    const m = await montar();
    const ficha = await m.salvarFicha();
    ficha.acrescentarItemAvulso(
      { id: 'avulso-1', nome: 'Papel do banco', nomeSimples: 'o papel do banco', camada: 2 },
      m.relogio.agora(),
      'tec-coop',
    );
    await m.repositorio.salvar(ficha);
    expect(await m.indicar.executar({ ator: tecnica, fichaId: 'f1', itemId: 'avulso-1' })).toEqual({
      requisitoId: null,
      tipo: 'sem-unidade',
    });
    expect(await m.indicar.executar({ ator: tecnica, fichaId: 'f1', itemId: 'caf' })).toEqual({
      requisitoId: 'caf',
      tipo: 'sem-unidade',
    });
    await expect(
      m.indicar.executar({ ator: tecnica, fichaId: 'f1', itemId: 'nada' }),
    ).rejects.toMatchObject({ codigo: 'ITEM_NAO_ENCONTRADO' });
    await expect(
      m.indicar.executar({ ator: ATORES.tecnicoDaEmpaer, fichaId: 'f1', itemId: 'caf' }),
    ).rejects.toBeDefined();
  });
});
