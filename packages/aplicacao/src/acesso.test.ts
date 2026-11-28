import { describe, expect, it } from 'vitest';
import { podeVerFicha } from './acesso';
import { ATORES } from './testes/dubles';
import { cenario, novaFicha } from './testes/cenario';

const { tecnicaDaCooperativa: coop, tecnicoDaEmpaer: empaer } = ATORES;

describe('podeVerFicha', () => {
  it('ficha de uma instituição: só quem é dela', () => {
    const f = novaFicha({ id: 'f', telefone: '65999990001' });
    f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', new Date());
    expect(podeVerFicha(coop, f)).toBe(true);
    expect(podeVerFicha(empaer, f)).toBe(false);
  });

  it('ficha sem instituição: ninguém vê antes de virar lead; todos veem na fila geral', () => {
    const f = novaFicha({ id: 'f', telefone: '65999990001', origem: 'whatsapp' });
    expect(podeVerFicha(coop, f)).toBe(false);
    f.mudarEtapa('em-validacao', 'sistema', new Date());
    expect(podeVerFicha(coop, f)).toBe(false);
    f.mudarEtapa('novo-lead', 'sistema', new Date());
    expect(podeVerFicha(coop, f)).toBe(true);
    expect(podeVerFicha(empaer, f)).toBe(true);
  });
});

describe('AcessoAFichas', () => {
  it('registra cada acesso na trilha', async () => {
    const { repositorio, trilha, acesso } = cenario();
    const f = novaFicha({ id: 'f', telefone: '65999990001' });
    f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', new Date());
    await repositorio.salvar(f);
    await acesso.abrir(coop, 'f', 'visualizou');
    expect(trilha.registros).toEqual([
      {
        fichaId: 'f',
        usuarioId: 'tec-coop',
        acao: 'visualizou',
        em: new Date('2026-11-29T12:00:00Z'),
      },
    ]);
  });

  it('ficha de outra instituição responde como inexistente e não entra na trilha', async () => {
    const { repositorio, trilha, acesso } = cenario();
    const f = novaFicha({ id: 'f', telefone: '65999990001' });
    f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', new Date());
    await repositorio.salvar(f);
    await expect(acesso.abrir(empaer, 'f', 'visualizou')).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
    expect(trilha.registros).toEqual([]);
  });
});
