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
    mensageiro.enviarTexto = () => Promise.reject(new Error('Evolution fora do ar'));
    await expect(caso.executar({ ator, fichaId: 'f1', texto: 'Oi' })).rejects.toThrow(
      'Evolution fora do ar',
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

  it('LGPD: CPF na resposta sai inteiro para o agricultor, mas fica mascarado na linha do tempo', async () => {
    const { repositorio, mensageiro, caso } = await montar();
    await caso.executar({ ator, fichaId: 'f1', texto: 'Confirme o CPF 529.982.247-25' });
    expect(mensageiro.enviadas[0]?.texto).toBe('Confirme o CPF 529.982.247-25');
    const ficha = await repositorio.buscarPorId('f1');
    expect(JSON.stringify(ficha?.foto().eventos)).not.toContain('529.982.247-25');
    expect(ficha?.eventos.at(-1)).toMatchObject({ texto: 'Confirme o CPF ***.982.247-**' });
  });

  it('corrida: o que o webhook grava durante o envio não é apagado pela resposta', async () => {
    const { repositorio, mensageiro, caso } = await montar();
    mensageiro.enviarTexto = async () => {
      const f = await repositorio.buscarPorId('f1');
      f?.registrarMensagemRecebida(
        { texto: 'chegou no meio', formato: 'texto', encaminhada: true },
        new Date('2026-11-30T12:00:00Z'),
      );
      if (f) await repositorio.salvar(f);
    };
    const devolvida = await caso.executar({ ator, fichaId: 'f1', texto: 'Oi' });
    const eventos = (await repositorio.buscarPorId('f1'))?.eventos ?? [];
    expect(eventos.map((e) => e.tipo).slice(-2)).toEqual(['mensagem-recebida', 'mensagem-enviada']);
    expect(devolvida.eventos).toHaveLength(eventos.length);
    // A mensagem que chegou antes da resposta foi respondida; o destaque acaba.
    expect((await repositorio.buscarPorId('f1'))?.aguardandoResposta).toBe(false);
  });
});
