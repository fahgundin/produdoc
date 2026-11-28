import { DIAS_DE_RETENCAO_DO_AUDIO } from '@produdoc/aplicacao';
import { describe, expect, it } from 'vitest';
import { diasDeRetencao } from '../src/adaptadores/saida/retencao-de-audios';

describe('prazo de retenção do áudio', () => {
  it('é de 15 dias por padrão', () => {
    expect(DIAS_DE_RETENCAO_DO_AUDIO).toBe(15);
    expect(diasDeRetencao(undefined)).toBe(15);
    expect(diasDeRetencao('')).toBe(15);
  });

  it('o ambiente pode encurtar o prazo', () => {
    expect(diasDeRetencao('7')).toBe(7);
    expect(diasDeRetencao('0')).toBe(0);
  });

  it.each(['16', '-1', 'abc'])('recusa "%s": o consentimento promete até 15 dias', (valor) => {
    expect(() => diasDeRetencao(valor)).toThrow('AUDIO_RETENCAO_DIAS');
  });
});
