import { ExtratorFixo } from '@produdoc/aplicacao/testes';
import type { ExtratorDeDados } from '@produdoc/aplicacao';
import { describe, expect, it } from 'vitest';
import { ExtratorComReserva } from './extrator-com-reserva';

const quebrado: ExtratorDeDados = {
  extrair: async () => {
    throw new Error('fora do ar');
  },
};

describe('ExtratorComReserva', () => {
  it('usa o principal quando ele responde', async () => {
    const principal = new ExtratorFixo({ sugestoes: [], naoSabe: ['areaHectares'] });
    const reserva = new ExtratorFixo();
    const r = await new ExtratorComReserva(principal, reserva).extrair('oi', ['areaHectares']);
    expect(r.naoSabe).toEqual(['areaHectares']);
    expect(reserva.pedidos).toHaveLength(0);
  });

  it('cai na reserva e avisa quando o principal falha', async () => {
    const reserva = new ExtratorFixo({ sugestoes: [], naoSabe: ['membros'] });
    const falhas: unknown[] = [];
    const r = await new ExtratorComReserva(quebrado, reserva, (e) => falhas.push(e)).extrair('oi', [
      'membros',
    ]);
    expect(r.naoSabe).toEqual(['membros']);
    expect(falhas).toHaveLength(1);
  });
});
