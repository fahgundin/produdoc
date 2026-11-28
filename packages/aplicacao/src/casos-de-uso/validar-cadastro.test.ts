import { novaFicha } from '../testes/cenario';
import { type ItemDoRelatorio } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import {
  PoliticaDeProvedorFixa,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  ValidadorFixo,
} from '../testes';
import { ValidarCadastro } from './validar-cadastro';

const AGORA = new Date('2026-11-28T12:00:00Z');

async function montar(
  opcoes: { itens?: ItemDoRelatorio[]; falha?: Error; permitido?: boolean } = {},
) {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const validador = new ValidadorFixo(opcoes.itens, opcoes.falha);
  const caso = new ValidarCadastro(
    repositorio,
    validador,
    new PoliticaDeProvedorFixa(opcoes.permitido ?? false),
    new RelogioFixo(new Date('2026-11-29T09:00:00Z')),
  );
  return { repositorio, validador, caso };
}

const fichaDeColeta = (completa = true) => {
  const f = novaFicha({
    id: 'f1',
    nomeResponsavel: 'Maria Exemplo',
    telefone: '65999990901',
    cpf: '52998224725',
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'whatsapp',
    agora: AGORA,
  });
  f.registrarMensagemRecebida(
    { texto: 'Meu CPF é 529.982.247-25 e tenho 12 hectares', formato: 'texto', encaminhada: false },
    AGORA,
  );
  if (completa) {
    f.registrarDado('areaHectares', 12, 'texto', AGORA);
    f.registrarDado('tipoDePosse', 'propria', 'texto', AGORA);
    f.registrarDado('atividades', ['horticultura'], 'texto', AGORA);
    f.registrarDado(
      'membros',
      [{ nome: 'João Exemplo', parentesco: 'conjuge', idade: 60, cpf: '52998224725' }],
      'texto',
      AGORA,
    );
  }
  return f;
};

const achado = (extra: Partial<ItemDoRelatorio> = {}): ItemDoRelatorio => ({
  assunto: 'tipoDePosse',
  situacao: 'inconsistente',
  justificativa: 'Disse que arrenda a terra, mas a posse registrada é própria',
  evidencia: '"arrendo a terra"',
  origem: 'verificacao',
  ...extra,
});

describe('ValidarCadastro', () => {
  it('ficha completa e coerente vira novo-lead com relatório "pronto"', async () => {
    const { repositorio, caso } = await montar();
    await repositorio.salvar(fichaDeColeta());

    expect(await caso.executar('f1')).toEqual({ validada: true, indicador: 'pronto' });

    const f = (await repositorio.buscarPorId('f1'))!;
    expect(f.etapa).toBe('novo-lead');
    expect(f.validacao).toMatchObject({ indicador: 'pronto', validador: 'fixo' });
    const etapas = f.eventos.flatMap((e) => (e.tipo === 'etapa-alterada' ? [e] : []));
    expect(etapas.map((e) => [e.de, e.para, e.autor])).toEqual([
      ['em-coleta', 'em-validacao', 'sistema'],
      ['em-validacao', 'novo-lead', 'sistema'],
    ]);
    expect(etapas[1]?.observacao).toBe('Validação concluída: pronto');
  });

  it('achado do agente: precisa de atenção, e os itens saem com origem "agente"', async () => {
    const { repositorio, caso } = await montar({ itens: [achado()] });
    await repositorio.salvar(fichaDeColeta());
    expect(await caso.executar('f1')).toEqual({ validada: true, indicador: 'precisa-de-atencao' });
    const f = (await repositorio.buscarPorId('f1'))!;
    expect(f.validacao?.itens.find((i) => i.origem === 'agente')?.assunto).toBe('tipoDePosse');
    expect(f.eventos.at(-1)).toMatchObject({
      observacao: 'Validação concluída: precisa de atenção',
    });
  });

  it('o validador não altera dados nem confirma campos', async () => {
    const { repositorio, caso } = await montar({ itens: [achado()] });
    const antes = fichaDeColeta();
    await repositorio.salvar(antes);
    await caso.executar('f1');
    const f = (await repositorio.buscarPorId('f1'))!;
    expect(f.dados.foto()).toEqual(antes.dados.foto());
    expect(f.eventos.filter((e) => e.tipo === 'dado-alterado')).toHaveLength(
      antes.eventos.filter((e) => e.tipo === 'dado-alterado').length,
    );
  });

  it('mínimos faltando: nada muda e o validador nem é chamado', async () => {
    const { repositorio, caso, validador } = await montar();
    await repositorio.salvar(fichaDeColeta(false));
    expect(await caso.executar('f1')).toEqual({
      validada: false,
      motivo: 'campos-minimos-faltando',
    });
    expect((await repositorio.buscarPorId('f1'))!.etapa).toBe('em-coleta');
    expect(validador.entradas).toHaveLength(0);
  });

  it('só valida ficha em coleta e que exista; não revalida', async () => {
    const { repositorio, caso, validador } = await montar();
    expect(await caso.executar('nao-existe')).toEqual({
      validada: false,
      motivo: 'ficha-nao-encontrada',
    });
    await repositorio.salvar(fichaDeColeta());
    await caso.executar('f1');
    expect(await caso.executar('f1')).toEqual({ validada: false, motivo: 'fora-da-coleta' });
    expect(validador.entradas).toHaveLength(1);
  });

  it('falha do validador não trava o lead: segue com as verificações', async () => {
    const { repositorio, caso } = await montar({ falha: new Error('rede caiu') });
    await repositorio.salvar(fichaDeColeta());
    expect(await caso.executar('f1')).toMatchObject({ validada: true });
    const f = (await repositorio.buscarPorId('f1'))!;
    expect(f.etapa).toBe('novo-lead');
    expect(f.validacao?.validador).toContain('indisponível');
  });

  it('ficha mudou durante a validação: não grava, a próxima mensagem valida de novo', async () => {
    const repositorio = new RepositorioDeFichasEmMemoria();
    await repositorio.salvar(fichaDeColeta());
    const validador = {
      validar: async () => {
        const f = (await repositorio.buscarPorId('f1'))!;
        f.registrarDado('comunidade', 'Capão Exemplo', 'texto', new Date('2026-11-28T12:30:00Z'));
        await repositorio.salvar(f);
        return { identificacao: 'lento', itens: [] };
      },
    };
    const caso = new ValidarCadastro(
      repositorio,
      validador,
      new PoliticaDeProvedorFixa(),
      new RelogioFixo(),
    );
    expect(await caso.executar('f1')).toEqual({ validada: false, motivo: 'ficha-mudou' });
    const f = (await repositorio.buscarPorId('f1'))!;
    expect(f.etapa).toBe('em-coleta');
    expect(f.validacao).toBeUndefined();
  });

  it('descarta item fora do formato e mascara CPF no texto do agente', async () => {
    const { repositorio, caso } = await montar({
      itens: [
        achado({ assunto: 'inventado' as never }),
        achado({ situacao: 'talvez' as never }),
        achado({ justificativa: '   ' }),
        achado({ evidencia: '' }),
        achado({ evidencia: 42 as never }),
        achado({ assunto: 'area' as never }),
        achado({
          assunto: 'areaHectares',
          justificativa: `Citou o CPF 529.982.247-25 ${'x'.repeat(500)}`,
          evidencia: 'disse 529.982.247-25',
        }),
      ],
    });
    await repositorio.salvar(fichaDeColeta());
    await caso.executar('f1');
    const doAgente = (await repositorio.buscarPorId('f1'))!.validacao!.itens.filter(
      (i) => i.origem === 'agente',
    );
    expect(doAgente).toHaveLength(1);
    expect(doAgente[0]?.justificativa).toContain('***.982.247-**');
    expect(doAgente[0]?.justificativa.length).toBeLessThanOrEqual(400);
    expect(JSON.stringify(doAgente)).not.toContain('529.982.247-25');
  });

  describe('o que o validador recebe', () => {
    it('nunca CPF, telefone, nomes nem o id da ficha', async () => {
      const { repositorio, caso, validador } = await montar({ permitido: true });
      await repositorio.salvar(fichaDeColeta());
      await caso.executar('f1');
      const entrada = validador.entradas[0]!;
      const texto = JSON.stringify(entrada);
      for (const proibido of [
        '52998224725',
        '529.982.247-25',
        '65999990901',
        'Maria',
        'João',
        'f1"',
      ]) {
        expect(texto).not.toContain(proibido);
      }
      expect(entrada.membros).toEqual([{ parentesco: 'conjuge', idade: 60 }]);
      expect(entrada.falas).toEqual(['Meu CPF é ***.982.247-** e tenho 12 hectares']);
      expect(entrada.campos.areaHectares).toMatchObject({ valor: 12, precisaRevisao: false });
      expect(entrada.podeUsarProvedorExterno).toBe(true);
      expect(entrada.verificacoes).toContainEqual({ assunto: 'municipio', situacao: 'ok' });
      expect(entrada.documentos).toHaveLength(7);
    });

    it('a política decide se o provedor externo pode ser usado', async () => {
      const { repositorio, caso, validador } = await montar({ permitido: false });
      await repositorio.salvar(fichaDeColeta());
      await caso.executar('f1');
      expect(validador.entradas[0]?.podeUsarProvedorExterno).toBe(false);
    });

    it('membro sem idade e só as 20 últimas falas', async () => {
      const { repositorio, caso, validador } = await montar();
      const f = fichaDeColeta();
      f.registrarDado('membros', [{ nome: 'Ana', parentesco: 'filho-ou-filha' }], 'texto', AGORA);
      for (let i = 0; i < 25; i++) {
        f.registrarMensagemRecebida(
          { texto: `fala ${i}`, formato: 'texto', encaminhada: false },
          AGORA,
        );
      }
      await repositorio.salvar(f);
      await caso.executar('f1');
      const entrada = validador.entradas[0]!;
      expect(entrada.membros).toEqual([{ parentesco: 'filho-ou-filha' }]);
      expect(entrada.falas).toHaveLength(20);
      expect(entrada.falas.at(-1)).toBe('fala 24');
    });
  });
});
