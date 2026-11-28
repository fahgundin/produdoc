import { describe, expect, it } from 'vitest';
import { ATORES, MensageiroEspiao } from '../testes/dubles';
import { cenario, novaFicha } from '../testes/cenario';
import { ErroDeAplicacao } from '../erros';
import { EnviarBoasVindas } from './enviar-boas-vindas';

const montar = async () => {
  const c = cenario();
  const ficha = novaFicha({ id: 'f1', telefone: '5565999990002', nomeResponsavel: 'João Exemplo' });
  ficha.atribuir({ instituicaoId: 'coop-1' }, 'tec-coop', c.relogio.agora());
  await c.repositorio.salvar(ficha);
  const mensageiro = new MensageiroEspiao();
  return { ...c, mensageiro, enviar: new EnviarBoasVindas(c.acesso, mensageiro, c.relogio) };
};

describe('EnviarBoasVindas', () => {
  it('com consentimento, envia as boas-vindas ao telefone da ficha e registra o acesso', async () => {
    const { enviar, mensageiro, trilha, relogio } = await montar();
    const r = await enviar.executar({
      ator: ATORES.tecnicaDaCooperativa,
      fichaId: 'f1',
      consentimentoConfirmado: true,
    });
    expect(r.enviadaEm).toEqual(relogio.agora());
    expect(mensageiro.enviadas).toHaveLength(1);
    expect(mensageiro.enviadas[0]?.telefone).toBe('5565999990002');
    expect(mensageiro.enviadas[0]?.texto).toContain('Olá, João!');
    expect(mensageiro.enviadas[0]?.texto).toContain('próximo passo');
    expect(await trilha.daFicha('f1')).toMatchObject([{ usuarioId: 'tec-coop', acao: 'alterou' }]);
  });

  it('sem consentimento, não envia nada', async () => {
    const { enviar, mensageiro } = await montar();
    await expect(
      enviar.executar({
        ator: ATORES.tecnicaDaCooperativa,
        fichaId: 'f1',
        consentimentoConfirmado: false,
      }),
    ).rejects.toMatchObject({ codigo: 'CONSENTIMENTO_NAO_CONFIRMADO' });
    expect(mensageiro.enviadas).toEqual([]);
  });

  it('ficha de outra instituição responde como inexistente e não envia', async () => {
    const { enviar, mensageiro } = await montar();
    const tentativa = enviar.executar({
      ator: ATORES.tecnicoDaEmpaer,
      fichaId: 'f1',
      consentimentoConfirmado: true,
    });
    await expect(tentativa).rejects.toBeInstanceOf(ErroDeAplicacao);
    await expect(tentativa).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
    expect(mensageiro.enviadas).toEqual([]);
  });
});
