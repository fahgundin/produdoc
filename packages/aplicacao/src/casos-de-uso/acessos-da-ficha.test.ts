import { describe, expect, it } from 'vitest';
import { ATORES } from '../testes/dubles';
import { cenario, novaFicha } from '../testes/cenario';
import { ListarAcessosDaFicha } from './acessos-da-ficha';

describe('ListarAcessosDaFicha', () => {
  const montar = async () => {
    const c = cenario();
    const f = novaFicha({ id: 'f', telefone: '65999990001' });
    f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', new Date());
    await c.repositorio.salvar(f);
    return { ...c, caso: new ListarAcessosDaFicha(c.acesso, c.trilha) };
  };

  it('administrador vê quem acessou (inclusive o próprio acesso)', async () => {
    const { acesso, caso } = await montar();
    await acesso.abrir(ATORES.tecnicaDaCooperativa, 'f', 'alterou');
    const acessos = await caso.executar(ATORES.adminDaCooperativa, 'f');
    expect(acessos.map((a) => [a.usuarioId, a.acao])).toEqual([
      ['tec-coop', 'alterou'],
      ['adm-coop', 'visualizou'],
    ]);
  });

  it('intermediário comum → ACESSO_NEGADO', async () => {
    const { caso } = await montar();
    await expect(caso.executar(ATORES.tecnicaDaCooperativa, 'f')).rejects.toMatchObject({
      codigo: 'ACESSO_NEGADO',
    });
  });
});
