import { describe, expect, it } from 'vitest';
import { ATORES, MensageiroEspiao } from '../testes/dubles';
import type { Ator } from '../acesso';
import { cenario, novaFicha } from '../testes/cenario';
import { EnviarBoasVindas } from './enviar-boas-vindas';

const montar = async () => {
  const c = cenario();
  const salvar = async (
    id: string,
    telefone: string,
    origem: 'painel' | 'whatsapp',
    instituicaoId?: string,
    lead = false,
  ) => {
    const ficha = novaFicha({ id, telefone, origem, nomeResponsavel: 'João Exemplo' });
    if (lead) {
      ficha.mudarEtapa('em-validacao', 'sistema', c.relogio.agora());
      ficha.mudarEtapa('novo-lead', 'sistema', c.relogio.agora());
    }
    if (instituicaoId) ficha.atribuir({ instituicaoId }, 'tec-coop', c.relogio.agora());
    await c.repositorio.salvar(ficha);
  };
  await salvar('f1', '5565999990002', 'painel', 'coop-1');
  await salvar('whats-geral', '5565999990003', 'whatsapp', undefined, true); // lead da fila geral: visível a qualquer instituição
  await salvar('whats-coop', '5565999990004', 'whatsapp', 'coop-1');
  await salvar('painel-geral', '5565999990005', 'painel');
  const mensageiro = new MensageiroEspiao();
  return { ...c, mensageiro, enviar: new EnviarBoasVindas(c.acesso, mensageiro, c.relogio) };
};

const pedir = (
  fichaId: string,
  ator: Ator = ATORES.tecnicaDaCooperativa,
  consentimento = true,
) => ({
  ator,
  fichaId,
  consentimentoConfirmado: consentimento,
});

describe('EnviarBoasVindas', () => {
  it('com consentimento, envia ao telefone da ficha e registra o envio na ficha', async () => {
    const { enviar, mensageiro, repositorio, relogio } = await montar();
    const r = await enviar.executar(pedir('f1'));
    expect(r.enviadaEm).toEqual(relogio.agora());
    expect(mensageiro.enviadas).toHaveLength(1);
    expect(mensageiro.enviadas[0]?.telefone).toBe('5565999990002');
    const texto = mensageiro.enviadas[0]?.texto ?? '';
    expect(texto).toContain('João, o próximo passo');
    expect(texto.match(/João/g)).toHaveLength(1);
    expect(texto).not.toMatch(/técnico cadastrou/);
    const salva = await repositorio.buscarPorId('f1');
    // O texto que saiu entra na linha do tempo como mensagem automática (#21).
    expect(salva?.eventos.at(-1)).toMatchObject({
      tipo: 'mensagem-enviada',
      automatica: true,
      texto,
    });
    expect(salva?.eventos.at(-2)).toEqual({
      tipo: 'boas-vindas-enviada',
      em: relogio.agora(),
      autor: 'tec-coop',
      telefone: '5565999990002',
      consentimentoConfirmadoPor: 'tec-coop',
    });
  });

  it('corrida: o que o webhook grava durante o envio não é apagado', async () => {
    const { acesso, relogio, repositorio } = await montar();
    const mensageiro = {
      enviarTexto: async () => {
        const f = await repositorio.buscarPorId('f1');
        f?.registrarMensagemRecebida(
          { texto: 'chegou no meio', formato: 'texto', encaminhada: true },
          relogio.agora(),
        );
        if (f) await repositorio.salvar(f);
      },
    };
    await new EnviarBoasVindas(acesso, mensageiro, relogio).executar(pedir('f1'));
    const salva = await repositorio.buscarPorId('f1');
    expect(salva?.eventos.map((e) => e.tipo).slice(-3)).toEqual([
      'mensagem-recebida',
      'boas-vindas-enviada',
      'mensagem-enviada',
    ]);
    // O convite é automático: não encerra o pedido de ajuda.
    expect(salva?.aguardandoResposta).toBe(true);
  });

  it('registra o acesso na trilha', async () => {
    const { enviar, trilha } = await montar();
    await enviar.executar(pedir('f1'));
    expect(await trilha.daFicha('f1')).toMatchObject([{ usuarioId: 'tec-coop', acao: 'alterou' }]);
  });

  it('sem consentimento, não envia nada nem registra', async () => {
    const { enviar, mensageiro, repositorio } = await montar();
    await expect(
      enviar.executar(pedir('f1', ATORES.tecnicaDaCooperativa, false)),
    ).rejects.toMatchObject({
      codigo: 'CONSENTIMENTO_NAO_CONFIRMADO',
    });
    expect(mensageiro.enviadas).toEqual([]);
    expect((await repositorio.buscarPorId('f1'))?.boasVindasEnviadasEm).toBeUndefined();
  });

  it('segundo pedido é recusado sem enviar de novo', async () => {
    const { enviar, mensageiro } = await montar();
    await enviar.executar(pedir('f1'));
    await expect(enviar.executar(pedir('f1'))).rejects.toMatchObject({
      codigo: 'BOAS_VINDAS_JA_ENVIADAS',
    });
    expect(mensageiro.enviadas).toHaveLength(1);
  });

  it('se o envio falha, nada é registrado e dá para tentar de novo', async () => {
    const { acesso, relogio, repositorio, mensageiro } = await montar();
    let falhar = true;
    const instavel = {
      enviarTexto: async (telefone: string, texto: string) => {
        if (falhar) throw new Error('fora do ar');
        await mensageiro.enviarTexto(telefone, texto);
      },
    };
    const enviar = new EnviarBoasVindas(acesso, instavel, relogio);
    await expect(enviar.executar(pedir('f1'))).rejects.toThrow('fora do ar');
    expect((await repositorio.buscarPorId('f1'))?.boasVindasEnviadasEm).toBeUndefined();
    falhar = false;
    await enviar.executar(pedir('f1'));
    expect(mensageiro.enviadas).toHaveLength(1);
  });

  it.each([
    [
      'lead do WhatsApp na fila geral (visível a qualquer instituição)',
      'whats-geral',
      ATORES.tecnicoDaEmpaer,
    ],
    [
      'lead do WhatsApp na fila geral, pela própria cooperativa',
      'whats-geral',
      ATORES.tecnicaDaCooperativa,
    ],
    [
      'ficha do WhatsApp atribuída à própria instituição',
      'whats-coop',
      ATORES.tecnicaDaCooperativa,
    ],
    ['ficha do painel sem instituição', 'painel-geral', ATORES.tecnicaDaCooperativa],
  ])('%s: recusa e não envia', async (_nome, id, ator) => {
    const { enviar, mensageiro } = await montar();
    await expect(enviar.executar(pedir(id, ator))).rejects.toMatchObject({
      codigo: 'BOAS_VINDAS_NAO_PERMITIDA',
    });
    expect(mensageiro.enviadas).toEqual([]);
  });

  it('ficha de outra instituição responde como inexistente', async () => {
    const { enviar, mensageiro } = await montar();
    await expect(enviar.executar(pedir('f1', ATORES.tecnicoDaEmpaer))).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
    expect(mensageiro.enviadas).toEqual([]);
  });
});
