import { describe, expect, it } from 'vitest';
import { municipiosDeMTNoTexto } from './municipios-de-mt';
import { emAndamento, pendenciasSemCar, type AtendimentoSemCar } from './atendimento-sem-car';
import { FichaFamilia } from './ficha-familia';

const agora = new Date('2026-11-29T12:00:00Z');
const base: AtendimentoSemCar = { etapa: 'imovel', iniciadoEm: agora, semCarRelatado: true };
const nova = () =>
  FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Agricultor(a)',
    telefone: '5565999990009',
    municipio: '',
    uf: 'MT',
    origem: 'whatsapp',
    agora,
  });

describe('atendimento sem CAR', () => {
  it('lista só o que falta, e relato de papel pede conferência', () => {
    expect(pendenciasSemCar(base)).toEqual([]);
    expect(
      pendenciasSemCar({
        ...base,
        relacao: 'assentamento',
        documentoDaTerra: 'nao-sabe',
        mapa: 'nao-tem',
        identificacao: 'tem',
      }),
    ).toEqual(['orientacao-especifica', 'documento-da-terra', 'mapa', 'conferencia']);
  });

  it('concluído, encerrado ou pausado não está em andamento', () => {
    expect(emAndamento(undefined)).toBe(false);
    expect(emAndamento(base)).toBe(true);
    expect(emAndamento({ ...base, etapa: 'concluido' })).toBe(false);
    expect(emAndamento({ ...base, etapa: 'encerrado' })).toBe(false);
    expect(emAndamento({ ...base, pausado: true })).toBe(false);
  });

  it('começa pelo município, ou pelo imóvel quando o município já é conhecido', () => {
    const ficha = nova();
    ficha.iniciarAtendimentoSemCar(true, agora);
    expect(ficha.atendimentoSemCar?.etapa).toBe('municipio');
    ficha.informarMunicipio('Poconé', agora);
    expect(ficha.municipio).toBe('Poconé');
    ficha.iniciarAtendimentoSemCar(true, agora);
    expect(ficha.atendimentoSemCar?.etapa).toBe('imovel');
  });

  it('sobrevive à persistência', () => {
    const ficha = nova();
    ficha.iniciarAtendimentoSemCar(false, agora);
    ficha.atualizarAtendimentoSemCar({ imovel: 'Sítio Exemplo' }, agora);
    const volta = FichaFamilia.restaurar(ficha.foto());
    expect(volta.atendimentoSemCar).toEqual(ficha.atendimentoSemCar);
  });

  it('não troca município já informado e ignora atualização sem atendimento', () => {
    const ficha = nova();
    ficha.atualizarAtendimentoSemCar({ imovel: 'x' }, agora);
    expect(ficha.atendimentoSemCar).toBeUndefined();
    ficha.informarMunicipio('Poconé', agora);
    ficha.informarMunicipio('Cáceres', agora);
    expect(ficha.municipio).toBe('Poconé');
  });

  it('acha o município na fala', () => {
    expect(municipiosDeMTNoTexto('é em pocone, mato grosso')).toEqual(['Poconé']);
    expect(municipiosDeMTNoTexto('Nova Brasilândia')).toEqual(['Nova Brasilândia']);
    expect(municipiosDeMTNoTexto('entre Poconé e Cáceres')).toEqual(['Cáceres', 'Poconé']);
    expect(municipiosDeMTNoTexto('comunidade Santa Luzia')).toEqual([]);
  });
});
