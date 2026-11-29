import { describe, expect, it } from 'vitest';
import { ATORES } from '../testes/dubles';
import { INSTANTE, cenario, novaFicha } from '../testes/cenario';
import { ConsultarFicha, ListarFichas } from './consultar-fichas';

const { tecnicaDaCooperativa: coop, tecnicoDaEmpaer: empaer } = ATORES;

describe('ConsultarFicha', () => {
  it('falha com FICHA_NAO_ENCONTRADA para id inexistente', async () => {
    await expect(new ConsultarFicha(cenario().acesso).executar(coop, 'x')).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
  });
});

describe('ListarFichas', () => {
  it('fila da instituição: irregular primeiro, depois menor progresso; filtra por UF', async () => {
    const { repositorio } = cenario();
    const daCoop = (id: string, telefone: string, uf = 'MT') => {
      const f = novaFicha({ id, telefone, uf });
      f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', INSTANTE);
      return f;
    };
    const avancada = daCoop('a', '65999990001');
    avancada.atualizarDocumento('cpf', 'conferido', INSTANTE);
    const nova = daCoop('b', '65999990002');
    const comProblema = daCoop('c', '65999990003');
    comProblema.atualizarDocumento('cpf', 'conferido', INSTANTE);
    comProblema.atualizarDocumento('car', 'irregular', INSTANTE, 'CAR suspenso');
    const outraUf = daCoop('d', '65999990004', 'PA');
    for (const f of [avancada, nova, comProblema, outraUf]) await repositorio.salvar(f);

    const fila = await new ListarFichas(repositorio).executar(coop, { uf: 'mt' });
    expect(fila.map((f) => f.id)).toEqual(['c', 'b', 'a']);
  });

  it('mensagem encaminhada sem resposta vai para o topo da fila, até alguém responder', async () => {
    const { repositorio } = cenario();
    const daCoop = (id: string, telefone: string) => {
      const f = novaFicha({ id, telefone });
      f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', INSTANTE);
      return f;
    };
    const comProblema = daCoop('c', '65999990001');
    comProblema.atualizarDocumento('car', 'irregular', INSTANTE, 'CAR suspenso');
    const pediuAjuda = daCoop('p', '65999990002');
    pediuAjuda.registrarMensagemRecebida(
      { texto: 'socorro', formato: 'texto', encaminhada: true },
      INSTANTE,
    );
    for (const f of [comProblema, pediuAjuda]) await repositorio.salvar(f);
    const listar = new ListarFichas(repositorio);
    expect((await listar.executar(coop)).map((f) => f.id)).toEqual(['p', 'c']);

    pediuAjuda.responderAoAgricultor('Já vou ver', coop.usuarioId, INSTANTE);
    await repositorio.salvar(pediuAjuda);
    expect((await listar.executar(coop)).map((f) => f.id)).toEqual(['c', 'p']);
  });

  it('não mostra fichas de outra instituição nem as que ainda não viraram lead', async () => {
    const { repositorio } = cenario();
    const daCoop = novaFicha({ id: 'coop', telefone: '65999990001' });
    daCoop.atribuir({ instituicaoId: 'coop-1' }, 'sistema', INSTANTE);
    const emColeta = novaFicha({ id: 'coleta', telefone: '65999990002', origem: 'whatsapp' });
    const lead = novaFicha({ id: 'lead', telefone: '65999990003', origem: 'whatsapp' });
    lead.mudarEtapa('em-validacao', 'sistema', INSTANTE);
    lead.mudarEtapa('novo-lead', 'sistema', INSTANTE);
    for (const f of [daCoop, emColeta, lead]) await repositorio.salvar(f);

    const listar = new ListarFichas(repositorio);
    expect((await listar.executar(coop)).map((f) => f.id).sort()).toEqual(['coop', 'lead']);
    expect((await listar.executar(empaer)).map((f) => f.id)).toEqual(['lead']);
  });

  it('filtra por pendência só entre as fichas que o ator pode ver', async () => {
    const { repositorio } = cenario();
    const com = (id: string, telefone: string, instituicaoId: string) => {
      const f = novaFicha({ id, telefone });
      f.atribuir({ instituicaoId }, 'sistema', INSTANTE);
      return f;
    };
    const irregular = com('irregular', '65999990001', 'coop-1');
    irregular.atualizarDocumento('car', 'irregular', INSTANTE, 'CAR suspenso');
    const pendente = com('pendente', '65999990002', 'coop-1');
    const resolvida = com('resolvida', '65999990003', 'coop-1');
    resolvida.atualizarDocumento('car', 'conferido', INSTANTE);
    const deFora = com('de-fora', '65999990004', 'empaer');
    deFora.atualizarDocumento('car', 'irregular', INSTANTE, 'CAR suspenso');
    for (const f of [irregular, pendente, resolvida, deFora]) await repositorio.salvar(f);

    const listar = new ListarFichas(repositorio);
    const ids = async (filtro: Parameters<ListarFichas['executar']>[1]) =>
      (await listar.executar(coop, filtro)).map((f) => f.id);
    expect(await ids({ pendencia: 'car' })).toEqual(['irregular', 'pendente']);
    expect(await ids({ pendencia: 'car', situacaoDaPendencia: 'irregular' })).toEqual([
      'irregular',
    ]);
    expect(await ids({ situacaoDaPendencia: 'irregular', uf: 'MT' })).toEqual(['irregular']);
  });
});
