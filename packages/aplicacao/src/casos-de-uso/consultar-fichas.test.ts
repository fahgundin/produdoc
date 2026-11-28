import { FichaFamilia } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { RepositorioDeFichasEmMemoria } from '../testes/dubles';
import { ConsultarFicha, ListarFichas } from './consultar-fichas';

const agora = new Date('2026-11-28T12:00:00Z');
const ficha = (id: string, telefone: string, uf = 'MT') =>
  FichaFamilia.criar({
    id,
    nomeResponsavel: `Família ${id}`,
    telefone,
    municipio: 'Poconé',
    uf,
    origem: 'painel',
    agora,
  });

describe('ConsultarFicha', () => {
  it('falha com FICHA_NAO_ENCONTRADA para id inexistente', async () => {
    await expect(
      new ConsultarFicha(new RepositorioDeFichasEmMemoria()).executar('x'),
    ).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
  });
});

describe('ListarFichas', () => {
  it('ordena a fila: irregular primeiro, depois menor progresso; e filtra por UF', async () => {
    const repo = new RepositorioDeFichasEmMemoria();
    const avancada = ficha('a', '65999990001');
    avancada.atualizarDocumento('cpf', 'conferido', agora);
    const nova = ficha('b', '65999990002');
    const comProblema = ficha('c', '65999990003');
    comProblema.atualizarDocumento('cpf', 'conferido', agora);
    comProblema.atualizarDocumento('car', 'irregular', agora, 'CAR suspenso');
    const outraUf = ficha('d', '65999990004', 'PA');
    for (const f of [avancada, nova, comProblema, outraUf]) await repo.salvar(f);

    const fila = await new ListarFichas(repo).executar({ uf: 'mt' });
    expect(fila.map((f) => f.id)).toEqual(['c', 'b', 'a']);
  });
});
