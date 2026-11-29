import { describe, expect, it } from 'vitest';
import { cenario, novaFicha } from '../testes/cenario';
import { ATORES, GeradorDeExportacaoEspiao, RelogioFixo } from '../testes/dubles';
import { ExportarFicha } from './exportar-ficha';

const montar = async () => {
  const c = cenario();
  const ficha = novaFicha({ id: 'f-1', telefone: '65999990001', nomeResponsavel: 'Maria Exemplo' });
  ficha.atribuir({ instituicaoId: 'coop-1' }, 'sistema', c.relogio.agora());
  ficha.registrarDado('comunidade', 'Comunidade em rascunho', 'audio', c.relogio.agora());
  ficha.registrarDado('areaHectares', 18, 'intermediario', c.relogio.agora());
  await c.repositorio.salvar(ficha);
  const geradores = { pdf: new GeradorDeExportacaoEspiao(), csv: new GeradorDeExportacaoEspiao() };
  // 02:30 em UTC ainda é o dia anterior em Mato Grosso.
  const relogio = new RelogioFixo(new Date('2026-11-29T02:30:00Z'));
  return { ...c, geradores, caso: new ExportarFicha(c.acesso, geradores, relogio) };
};

describe('ExportarFicha', () => {
  it('entrega ao gerador do formato só o que pode sair e devolve o arquivo', async () => {
    const { caso, geradores } = await montar();
    const r = await caso.executar(ATORES.tecnicaDaCooperativa, 'f-1', 'csv');

    expect(r.conteudo).toEqual(new Uint8Array([1, 2, 3]));
    expect(geradores.pdf.recebidas).toEqual([]);
    const [recebida] = geradores.csv.recebidas;
    expect(recebida?.geradaEm).toEqual(new Date('2026-11-29T02:30:00Z'));
    expect(recebida?.dados.filter((d) => d.conferido).map((d) => d.campo)).toEqual([
      'areaHectares',
    ]);
    expect(JSON.stringify(recebida)).not.toContain('rascunho');
  });

  it.each(['pdf', 'csv'] as const)(
    'o nome do arquivo %s não tem dado pessoal e usa a data de Mato Grosso',
    async (formato) => {
      const { caso } = await montar();
      const r = await caso.executar(ATORES.tecnicaDaCooperativa, 'f-1', formato);
      expect(r.nomeDoArquivo).toBe(`ficha-cadastral-f-1-2026-11-28.${formato}`);
    },
  );

  it('registra o acesso na trilha, como a consulta da ficha', async () => {
    const { caso, trilha } = await montar();
    await caso.executar(ATORES.tecnicaDaCooperativa, 'f-1', 'pdf');
    expect(trilha.registros.map((r) => [r.fichaId, r.usuarioId, r.acao])).toEqual([
      ['f-1', 'tec-coop', 'visualizou'],
    ]);
  });

  it('ficha de outra instituição não existe: nada é gerado nem registrado', async () => {
    const { caso, geradores, trilha } = await montar();
    await expect(caso.executar(ATORES.tecnicoDaEmpaer, 'f-1', 'pdf')).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
    expect(geradores.pdf.recebidas).toEqual([]);
    expect(trilha.registros).toEqual([]);
  });
});
