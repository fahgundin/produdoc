// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LinhaDoTempo } from './LinhaDoTempo';

const texto = 'O que você quer fazer agora?\n\n1 - Consultar meu CAF\n2 - Fazer meu CAF';
const comum = { em: '2026-11-28T12:00:00.000Z', autor: 'sistema', texto };

afterEach(cleanup);

describe('LinhaDoTempo', () => {
  it.each([
    { ...comum, tipo: 'mensagem-enviada' as const, automatica: true },
    { ...comum, tipo: 'mensagem-recebida' as const, formato: 'texto' as const, encaminhada: false },
  ])('preserva as quebras de linha de $tipo', (evento) => {
    render(<LinhaDoTempo eventos={[evento]} usuarioId="tecnica" />);

    const mensagem = screen.getByText((_, el) => el?.textContent === texto);
    expect(mensagem.className).toContain('whitespace-pre-wrap');
  });
});
