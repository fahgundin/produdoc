import type { ConteudoDaOrientacao } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { ATORES, GeradorDeIdSequencial } from '../testes/dubles';
import { cenarioComCatalogo, novaFicha } from '../testes/cenario';
import {
  ConsultarOrientacao,
  ConsultarVersaoDaOrientacao,
  CriarOrientacao,
  ListarOrientacoes,
  OrientadorDePendencias,
  OrientarPendenciaDaFicha,
  PublicarOrientacao,
  RedigirOrientacao,
  RetirarOrientacao,
} from './orientacoes';

const admin = ATORES.adminDaCooperativa;
const tecnica = ATORES.tecnicaDaCooperativa;

const conteudo = (extra: Partial<ConteudoDaOrientacao> = {}): ConteudoDaOrientacao => ({
  uf: 'MT',
  regras: [],
  finalidade: 'Comprovar a agricultura familiar.',
  passos: ['Procure o escritório da Empaer do município.'],
  documentosNecessarios: ['CPF'],
  atendimento: {
    servico: 'Emissão do CAF',
    canais: [{ tipo: 'presencial', descricao: 'Escritório municipal' }],
  },
  fonte: 'https://www.empaer.mt.gov.br/',
  ...extra,
});

const montar = async () => {
  const base = await cenarioComCatalogo();
  const { catalogo, relogio, acesso, repositorio } = base;
  const ids = new GeradorDeIdSequencial();
  const orientador = new OrientadorDePendencias(catalogo);
  return {
    ...base,
    criar: new CriarOrientacao(catalogo, ids, relogio),
    redigir: new RedigirOrientacao(catalogo, relogio),
    publicar: new PublicarOrientacao(catalogo, relogio),
    retirar: new RetirarOrientacao(catalogo, relogio),
    listar: new ListarOrientacoes(catalogo),
    consultar: new ConsultarOrientacao(catalogo),
    versao: new ConsultarVersaoDaOrientacao(catalogo),
    orientar: new OrientarPendenciaDaFicha(acesso, orientador),
    orientador,
    salvarFicha: async (id = 'f1', extra = {}) => {
      const ficha = novaFicha({ id, telefone: '65999990001', ...extra });
      ficha.atribuir({ instituicaoId: 'coop-1' }, 'sistema', relogio.agora());
      await repositorio.salvar(ficha);
      return ficha;
    },
  };
};

describe('orientações de regularização', () => {
  it('administrador cria rascunho ligado a um requisito do catálogo', async () => {
    const { criar, consultar } = await montar();
    const o = await criar.executar({ ator: admin, requisitoId: 'caf', conteudo: conteudo() });
    expect(o.requisitoId).toBe('caf');
    expect((await consultar.executar(o.id)).versoes[0]).toMatchObject({
      versao: 1,
      estado: 'rascunho',
      redigidaPor: 'adm-coop',
    });
  });

  it('recusa requisito fora do catálogo e fonte ausente; nada é salvo', async () => {
    const { criar, listar } = await montar();
    await expect(
      criar.executar({ ator: admin, requisitoId: 'nada', conteudo: conteudo() }),
    ).rejects.toMatchObject({ codigo: 'REQUISITO_NAO_ENCONTRADO' });
    await expect(
      criar.executar({ ator: admin, requisitoId: 'caf', conteudo: conteudo({ fonte: '' }) }),
    ).rejects.toMatchObject({ codigo: 'FONTE_OBRIGATORIA' });
    expect(await listar.executar()).toEqual([]);
  });

  it('só o administrador redige, publica e retira', async () => {
    const { criar, redigir, publicar, retirar } = await montar();
    const negado = { codigo: 'ACESSO_NEGADO' };
    await expect(
      criar.executar({ ator: tecnica, requisitoId: 'caf', conteudo: conteudo() }),
    ).rejects.toMatchObject(negado);
    const o = await criar.executar({ ator: admin, requisitoId: 'caf', conteudo: conteudo() });
    await expect(
      redigir.executar({ ator: tecnica, id: o.id, conteudo: conteudo() }),
    ).rejects.toMatchObject(negado);
    await expect(publicar.executar({ ator: tecnica, id: o.id, versao: 1 })).rejects.toMatchObject(
      negado,
    );
    await expect(retirar.executar({ ator: tecnica, id: o.id, motivo: 'x' })).rejects.toMatchObject(
      negado,
    );
  });

  it('orientação inexistente responde não encontrada', async () => {
    const { redigir, publicar, retirar, consultar, versao } = await montar();
    const erro = { codigo: 'ORIENTACAO_NAO_ENCONTRADA' };
    await expect(consultar.executar('x')).rejects.toMatchObject(erro);
    await expect(versao.executar('x', 1)).rejects.toMatchObject(erro);
    await expect(
      redigir.executar({ ator: admin, id: 'x', conteudo: conteudo() }),
    ).rejects.toMatchObject(erro);
    await expect(publicar.executar({ ator: admin, id: 'x', versao: 1 })).rejects.toMatchObject(
      erro,
    );
    await expect(retirar.executar({ ator: admin, id: 'x', motivo: 'm' })).rejects.toMatchObject(
      erro,
    );
  });

  it('publica, abre nova versão, publica de novo e guarda a versão histórica', async () => {
    const { criar, redigir, publicar, retirar, versao, listar, relogio } = await montar();
    const o = await criar.executar({ ator: admin, requisitoId: 'caf', conteudo: conteudo() });
    await publicar.executar({ ator: admin, id: o.id, versao: 1 });
    await redigir.executar({ ator: admin, id: o.id, conteudo: conteudo({ finalidade: 'Nova' }) });
    const depois = await publicar.executar({ ator: admin, id: o.id, versao: 2 });
    expect(depois.vigente()).toMatchObject({
      versao: 2,
      revisao: { por: 'adm-coop', em: relogio.agora() },
    });
    const historica = await versao.executar(o.id, 1);
    expect(historica.versao).toMatchObject({
      estado: 'retirado',
      conteudo: expect.objectContaining({ finalidade: 'Comprovar a agricultura familiar.' }),
    });
    await expect(versao.executar(o.id, 9)).rejects.toMatchObject({
      codigo: 'VERSAO_NAO_ENCONTRADA',
    });
    await retirar.executar({ ator: admin, id: o.id, motivo: 'Fonte mudou' });
    expect((await listar.executar({ requisitoId: 'caf' }))[0]?.vigente()).toBeUndefined();
    expect(await listar.executar({ requisitoId: 'car' })).toEqual([]);
  });
});

describe('orientar a pendência de uma ficha', () => {
  it('entrega a versão publicada que vale para a região, com o requisito e a versão', async () => {
    const { criar, publicar, redigir, orientar, salvarFicha, trilha } = await montar();
    await salvarFicha();
    const o = await criar.executar({ ator: admin, requisitoId: 'caf', conteudo: conteudo() });
    await publicar.executar({ ator: admin, id: o.id, versao: 1 });
    await redigir.executar({
      ator: admin,
      id: o.id,
      conteudo: conteudo({ finalidade: 'Rascunho' }),
    });
    const r = await orientar.executar({ ator: tecnica, fichaId: 'f1', itemId: 'caf' });
    expect(r).toMatchObject({
      requisitoId: 'caf',
      tipo: 'orientacao',
      orientacaoId: o.id,
      versao: { versao: 1, estado: 'publicado' },
    });
    expect(trilha.registros.at(-1)).toMatchObject({ fichaId: 'f1', acao: 'visualizou' });
  });

  it('sem orientação publicada, ou de outra região, pede encaminhamento humano', async () => {
    const { criar, publicar, orientar, salvarFicha } = await montar();
    await salvarFicha();
    await criar.executar({ ator: admin, requisitoId: 'caf', conteudo: conteudo() });
    const pa = await criar.executar({
      ator: admin,
      requisitoId: 'caf',
      conteudo: conteudo({ uf: 'PA' }),
    });
    await publicar.executar({ ator: admin, id: pa.id, versao: 1 });
    expect(await orientar.executar({ ator: tecnica, fichaId: 'f1', itemId: 'caf' })).toEqual({
      requisitoId: 'caf',
      tipo: 'sem-orientacao-confiavel',
      motivo: 'ausente',
    });
  });

  it('conflito entre duas orientações publicadas pede encaminhamento humano', async () => {
    const { criar, publicar, orientar, salvarFicha } = await montar();
    await salvarFicha();
    for (let i = 0; i < 2; i++) {
      const o = await criar.executar({ ator: admin, requisitoId: 'caf', conteudo: conteudo() });
      await publicar.executar({ ator: admin, id: o.id, versao: 1 });
    }
    expect(await orientar.executar({ ator: tecnica, fichaId: 'f1', itemId: 'caf' })).toMatchObject({
      tipo: 'sem-orientacao-confiavel',
      motivo: 'conflito',
    });
  });

  it('item avulso não tem orientação; item inexistente e ficha invisível dão erro', async () => {
    const { orientar, salvarFicha, repositorio } = await montar();
    const ficha = await salvarFicha();
    ficha.acrescentarItemAvulso(
      { id: 'avulso-1', nome: 'Papel do banco', nomeSimples: 'o papel do banco', camada: 2 },
      new Date('2026-11-29T12:00:00Z'),
      'tec-coop',
    );
    await repositorio.salvar(ficha);
    expect(await orientar.executar({ ator: tecnica, fichaId: 'f1', itemId: 'avulso-1' })).toEqual({
      requisitoId: null,
      tipo: 'sem-orientacao-confiavel',
      motivo: 'ausente',
    });
    await expect(
      orientar.executar({ ator: tecnica, fichaId: 'f1', itemId: 'nada' }),
    ).rejects.toMatchObject({ codigo: 'ITEM_NAO_ENCONTRADO' });
    await expect(
      orientar.executar({ ator: ATORES.tecnicoDaEmpaer, fichaId: 'f1', itemId: 'caf' }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
  });

  it('o orientador serve ao bot com a ficha já aberta', async () => {
    const { criar, publicar, orientador, salvarFicha } = await montar();
    const ficha = await salvarFicha();
    const o = await criar.executar({
      ator: admin,
      requisitoId: 'caf',
      conteudo: conteudo({ municipios: ['Poconé'] }),
    });
    await publicar.executar({ ator: admin, id: o.id, versao: 1 });
    expect((await orientador.orientar(ficha, 'caf')).tipo).toBe('orientacao');
  });
});
