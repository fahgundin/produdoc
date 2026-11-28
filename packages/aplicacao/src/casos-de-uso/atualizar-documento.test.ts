import { describe, expect, it } from 'vitest';
import { ATORES, MensageiroEspiao } from '../testes/dubles';
import { INSTANTE, cenario, novaFicha } from '../testes/cenario';
import { AtualizarDocumento } from './atualizar-documento';

const ator = ATORES.tecnicaDaCooperativa;

const montar = async () => {
  const { repositorio, relogio, acesso, trilha } = cenario();
  const mensageiro = new MensageiroEspiao();
  const f = novaFicha({ id: 'f1', telefone: '65999990001', nomeResponsavel: 'Ana Exemplo' });
  f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', INSTANTE);
  await repositorio.salvar(f);
  return {
    repositorio,
    mensageiro,
    trilha,
    caso: new AtualizarDocumento(acesso, mensageiro, relogio),
  };
};

describe('AtualizarDocumento', () => {
  it('persiste, avisa o agricultor quando o próximo passo muda e registra o acesso', async () => {
    const { repositorio, mensageiro, trilha, caso } = await montar();
    await caso.executar({ ator, fichaId: 'f1', itemId: 'cpf', situacao: 'conferido' });
    expect((await repositorio.buscarPorId('f1'))?.proximoPasso()?.id).toBe('identidade');
    expect(mensageiro.enviadas).toEqual([
      { telefone: '5565999990001', texto: expect.stringContaining('RG ou a CNH') as string },
    ]);
    expect(trilha.registros.map((r) => r.acao)).toEqual(['alterou']);
  });

  it('a mudança de situação entra no histórico do checklist com o usuário da sessão', async () => {
    const { repositorio, caso } = await montar();
    await caso.executar({ ator, fichaId: 'f1', itemId: 'cpf', situacao: 'enviado' });
    expect((await repositorio.buscarPorId('f1'))?.checklist.historico.at(-1)).toMatchObject({
      tipo: 'situacao-alterada',
      autor: 'tec-coop',
      itemId: 'cpf',
      para: 'enviado',
    });
  });

  it('item que não está no checklist da ficha é recusado', async () => {
    const { caso } = await montar();
    await expect(
      caso.executar({ ator, fichaId: 'f1', itemId: 'passaporte', situacao: 'enviado' }),
    ).rejects.toMatchObject({ codigo: 'ITEM_NAO_ENCONTRADO' });
  });

  it('não manda mensagem quando o próximo passo continua o mesmo', async () => {
    const { mensageiro, caso } = await montar();
    await caso.executar({ ator, fichaId: 'f1', itemId: 'caf', situacao: 'enviado' });
    expect(mensageiro.enviadas).toHaveLength(0);
  });

  it('avisa o problema quando o documento fica irregular', async () => {
    const { mensageiro, caso } = await montar();
    await caso.executar({
      ator,
      fichaId: 'f1',
      itemId: 'car',
      situacao: 'irregular',
      observacao: 'CAR suspenso',
    });
    expect(mensageiro.enviadas[0]?.texto).toContain('problema com o CAR');
  });

  it('registra na linha do tempo a mudança do documento (com autor) e o aviso enviado', async () => {
    const { repositorio, caso } = await montar();
    await caso.executar({ ator, fichaId: 'f1', itemId: 'cpf', situacao: 'conferido' });
    const eventos = (await repositorio.buscarPorId('f1'))?.eventos.slice(-2);
    expect(eventos).toMatchObject([
      {
        tipo: 'documento-alterado',
        autor: 'tec-coop',
        documento: 'cpf',
        de: 'pendente',
        para: 'conferido',
      },
      { tipo: 'mensagem-enviada', autor: 'sistema', automatica: true },
    ]);
  });

  it('sem aviso ao agricultor, só a mudança do documento entra na linha do tempo', async () => {
    const { repositorio, caso } = await montar();
    await caso.executar({ ator, fichaId: 'f1', itemId: 'caf', situacao: 'enviado' });
    const eventos = (await repositorio.buscarPorId('f1'))?.eventos.slice(-1);
    expect(eventos).toMatchObject([{ tipo: 'documento-alterado', documento: 'caf' }]);
  });

  it('corrida: o que chega durante o envio do aviso não é apagado', async () => {
    const { repositorio, mensageiro, caso } = await montar();
    mensageiro.enviarTexto = async () => {
      const f = await repositorio.buscarPorId('f1');
      f?.registrarMensagemRecebida({ texto: 'oi', formato: 'texto', encaminhada: false }, INSTANTE);
      if (f) await repositorio.salvar(f);
    };
    const devolvida = await caso.executar({
      ator,
      fichaId: 'f1',
      itemId: 'cpf',
      situacao: 'conferido',
    });
    const tipos = (await repositorio.buscarPorId('f1'))?.eventos.map((e) => e.tipo).slice(-3);
    expect(tipos).toEqual(['documento-alterado', 'mensagem-recebida', 'mensagem-enviada']);
    expect(devolvida.ficha.eventos.at(-1)?.tipo).toBe('mensagem-enviada');
  });

  it('envio que falha não vira erro: a mudança fica salva e o resultado avisa', async () => {
    const { repositorio, mensageiro, caso } = await montar();
    mensageiro.enviarTexto = () => Promise.reject(new Error('Evolution fora do ar'));
    const r = await caso.executar({ ator, fichaId: 'f1', itemId: 'cpf', situacao: 'conferido' });
    expect(r.avisoNaoEnviado).toBe(true);
    const salva = await repositorio.buscarPorId('f1');
    expect(salva?.proximoPasso()?.id).toBe('identidade');
    expect(salva?.eventos.map((e) => e.tipo)).not.toContain('mensagem-enviada');
  });

  it('aviso enviado, ou desnecessário, não é falha', async () => {
    const { caso } = await montar();
    const enviado = await caso.executar({
      ator,
      fichaId: 'f1',
      itemId: 'cpf',
      situacao: 'conferido',
    });
    const semAviso = await caso.executar({
      ator,
      fichaId: 'f1',
      itemId: 'caf',
      situacao: 'enviado',
    });
    expect([enviado.avisoNaoEnviado, semAviso.avisoNaoEnviado]).toEqual([false, false]);
  });

  it('avisa quando a conferência do último documento enviado conclui a lista', async () => {
    const { repositorio, mensageiro, caso } = await montar();
    const ficha = (await repositorio.buscarPorId('f1'))!;
    for (const d of ficha.documentos) ficha.atualizarDocumento(d.tipo, 'conferido', INSTANTE);
    ficha.atualizarDocumento('car', 'enviado', INSTANTE);
    await repositorio.salvar(ficha);
    await caso.executar({ ator, fichaId: 'f1', itemId: 'car', situacao: 'conferido' });
    expect(mensageiro.enviadas[0]?.texto).toContain('já conferiu');
  });

  it('ficha de outra instituição é inexistente para o ator', async () => {
    const { caso } = await montar();
    await expect(
      caso.executar({
        ator: ATORES.tecnicoDaEmpaer,
        fichaId: 'f1',
        itemId: 'cpf',
        situacao: 'conferido',
      }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
  });
});
