import { FichaFamilia } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { MensageiroEspiao, RelogioFixo, RepositorioDeFichasEmMemoria } from '../testes/dubles';
import { AtualizarDocumento } from './atualizar-documento';

const montar = async () => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const mensageiro = new MensageiroEspiao();
  await repositorio.salvar(
    FichaFamilia.criar({
      id: 'f1',
      nomeResponsavel: 'Ana Exemplo',
      telefone: '65999990001',
      municipio: 'Poconé',
      uf: 'MT',
      origem: 'painel',
      agora: new Date('2026-11-28T12:00:00Z'),
    }),
  );
  return {
    repositorio,
    mensageiro,
    caso: new AtualizarDocumento(repositorio, mensageiro, new RelogioFixo()),
  };
};

describe('AtualizarDocumento', () => {
  it('persiste a mudança e avisa o agricultor quando o próximo passo muda', async () => {
    const { repositorio, mensageiro, caso } = await montar();
    await caso.executar({ fichaId: 'f1', tipo: 'cpf', situacao: 'conferido' });
    expect((await repositorio.buscarPorId('f1'))?.proximoPasso()?.tipo).toBe('identidade');
    expect(mensageiro.enviadas).toEqual([
      { telefone: '5565999990001', texto: expect.stringContaining('RG ou a CNH') as string },
    ]);
  });

  it('não manda mensagem quando o próximo passo continua o mesmo', async () => {
    const { mensageiro, caso } = await montar();
    await caso.executar({ fichaId: 'f1', tipo: 'caf', situacao: 'enviado' });
    expect(mensageiro.enviadas).toHaveLength(0);
  });

  it('avisa o problema quando o documento fica irregular', async () => {
    const { mensageiro, caso } = await montar();
    await caso.executar({
      fichaId: 'f1',
      tipo: 'car',
      situacao: 'irregular',
      observacao: 'CAR suspenso',
    });
    expect(mensageiro.enviadas[0]?.texto).toContain('problema com o CAR');
  });

  it('falha para ficha inexistente', async () => {
    const { caso } = await montar();
    await expect(
      caso.executar({ fichaId: 'x', tipo: 'cpf', situacao: 'conferido' }),
    ).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
  });
});
