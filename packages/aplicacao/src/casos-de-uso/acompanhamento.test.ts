import { Usuario } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { ATORES, RepositorioDeUsuariosEmMemoria } from '../testes/dubles';
import { INSTANTE, cenario, novaFicha } from '../testes/cenario';
import { AtribuirFicha, MudarEtapa } from './acompanhamento';

const {
  tecnicaDaCooperativa: tecnica,
  adminDaCooperativa: admin,
  tecnicoDaEmpaer: empaer,
} = ATORES;

const usuario = (id: string, instituicaoId: string) =>
  Usuario.criar({
    id,
    nome: `Usuário ${id}`,
    email: `${id}@exemplo.org`,
    instituicaoId,
    papel: 'intermediario',
    senhaCifrada: 'x',
  });

const montar = async () => {
  const { repositorio, relogio, acesso } = cenario();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  await usuarios.salvar(usuario('tec-coop', 'coop-1'));
  await usuarios.salvar(usuario('colega-coop', 'coop-1'));
  await usuarios.salvar(usuario('tec-empaer', 'empaer'));

  const lead = novaFicha({ id: 'lead', telefone: '65999990001', origem: 'whatsapp' });
  lead.mudarEtapa('em-validacao', 'sistema', INSTANTE);
  lead.mudarEtapa('novo-lead', 'sistema', INSTANTE);
  await repositorio.salvar(lead);
  return {
    repositorio,
    mudar: new MudarEtapa(acesso, relogio),
    atribuir: new AtribuirFicha(acesso, usuarios, relogio),
  };
};

describe('MudarEtapa', () => {
  it('o autor do evento é o usuário da sessão', async () => {
    const { repositorio, mudar } = await montar();
    await mudar.executar({
      ator: tecnica,
      fichaId: 'lead',
      etapa: 'em-conferencia',
      observacao: 'Vou visitar',
    });
    const f = await repositorio.buscarPorId('lead');
    expect(f?.etapa).toBe('em-conferencia');
    expect(f?.eventos.at(-1)).toMatchObject({
      tipo: 'etapa-alterada',
      autor: 'tec-coop',
      de: 'novo-lead',
    });
  });

  it('propaga transição inválida do domínio', async () => {
    const { mudar } = await montar();
    await expect(
      mudar.executar({ ator: tecnica, fichaId: 'lead', etapa: 'pronto-para-proposta' }),
    ).rejects.toMatchObject({
      codigo: 'TRANSICAO_INVALIDA',
    });
  });
});

describe('AtribuirFicha', () => {
  it('intermediário assume um lead da fila geral para a própria instituição', async () => {
    const { repositorio, atribuir } = await montar();
    await atribuir.executar({ ator: tecnica, fichaId: 'lead' });
    const f = await repositorio.buscarPorId('lead');
    expect([f?.instituicaoId, f?.intermediarioId]).toEqual(['coop-1', 'tec-coop']);
  });

  it('depois de assumido, o lead some para as outras instituições', async () => {
    const { atribuir } = await montar();
    await atribuir.executar({ ator: tecnica, fichaId: 'lead' });
    await expect(atribuir.executar({ ator: empaer, fichaId: 'lead' })).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
  });

  it('intermediário comum não atribui a colega', async () => {
    const { atribuir } = await montar();
    await expect(
      atribuir.executar({ ator: tecnica, fichaId: 'lead', intermediarioId: 'colega-coop' }),
    ).rejects.toMatchObject({
      codigo: 'ACESSO_NEGADO',
    });
  });

  it('administrador distribui para colega da mesma instituição, e só para ela', async () => {
    const { repositorio, atribuir } = await montar();
    await atribuir.executar({ ator: admin, fichaId: 'lead', intermediarioId: 'colega-coop' });
    expect((await repositorio.buscarPorId('lead'))?.intermediarioId).toBe('colega-coop');
    for (const id of ['tec-empaer', 'nao-existe']) {
      await expect(
        atribuir.executar({ ator: admin, fichaId: 'lead', intermediarioId: id }),
      ).rejects.toMatchObject({
        codigo: 'INTERMEDIARIO_INVALIDO',
      });
    }
  });
});
