import { describe, expect, it } from 'vitest';
import { ATORES, MensageiroEspiao } from '../testes/dubles';
import { INSTANTE, cenario, novaFicha } from '../testes/cenario';
import { ResponderAoAgricultor } from './responder-ao-agricultor';

const ator = ATORES.tecnicaDaCooperativa;

const montar = async () => {
  const { repositorio, relogio, acesso, trilha } = cenario();
  const mensageiro = new MensageiroEspiao();
  const f = novaFicha({ id: 'f1', telefone: '65999990001', origem: 'whatsapp' });
  f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', INSTANTE);
  f.registrarMensagemRecebida({ texto: 'socorro', formato: 'texto', encaminhada: true }, INSTANTE);
  await repositorio.salvar(f);
  return {
    repositorio,
    mensageiro,
    trilha,
    caso: new ResponderAoAgricultor(acesso, mensageiro, relogio),
  };
};

describe('ResponderAoAgricultor', () => {
  it('envia pelo mesmo número (porta Mensageiro), registra o autor e encerra o destaque', async () => {
    const { repositorio, mensageiro, trilha, caso } = await montar();
    expect((await repositorio.buscarPorId('f1'))?.aguardandoResposta).toBe(true);

    await caso.executar({ ator, fichaId: 'f1', texto: '  Oi, sou da cooperativa.  ' });

    expect(mensageiro.enviadas).toEqual([
      { telefone: '5565999990001', texto: 'Oi, sou da cooperativa.' },
    ]);
    const ficha = await repositorio.buscarPorId('f1');
    expect(ficha?.eventos.at(-1)).toEqual({
      tipo: 'mensagem-enviada',
      em: new Date('2026-11-29T12:00:00Z'),
      autor: 'tec-coop',
      texto: 'Oi, sou da cooperativa.',
      automatica: false,
    });
    expect(ficha?.aguardandoResposta).toBe(false);
    expect(trilha.registros.map((r) => r.acao)).toEqual(['alterou']);
  });

  it('mensagem vazia ou longa demais é recusada sem enviar nada', async () => {
    const { mensageiro, caso } = await montar();
    await expect(caso.executar({ ator, fichaId: 'f1', texto: '   ' })).rejects.toMatchObject({
      codigo: 'MENSAGEM_VAZIA',
    });
    await expect(
      caso.executar({ ator, fichaId: 'f1', texto: 'x'.repeat(5000) }),
    ).rejects.toMatchObject({ codigo: 'MENSAGEM_LONGA_DEMAIS' });
    expect(mensageiro.enviadas).toEqual([]);
  });

  it('se o envio falhar, nada entra na linha do tempo e o destaque continua', async () => {
    const { repositorio, mensageiro, caso } = await montar();
    mensageiro.enviarTexto = () => Promise.reject(new Error('Meta fora do ar'));
    await expect(caso.executar({ ator, fichaId: 'f1', texto: 'Oi' })).rejects.toThrow(
      'Meta fora do ar',
    );
    const ficha = await repositorio.buscarPorId('f1');
    expect(ficha?.eventos.some((e) => e.tipo === 'mensagem-enviada')).toBe(false);
    expect(ficha?.aguardandoResposta).toBe(true);
  });

  it('respeita a visibilidade: ficha de outra instituição é inexistente e nada é enviado', async () => {
    const { mensageiro, caso } = await montar();
    await expect(
      caso.executar({ ator: ATORES.tecnicoDaEmpaer, fichaId: 'f1', texto: 'Oi' }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
    expect(mensageiro.enviadas).toEqual([]);
  });
});
