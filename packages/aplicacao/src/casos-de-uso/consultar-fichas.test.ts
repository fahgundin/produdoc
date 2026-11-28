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
});
