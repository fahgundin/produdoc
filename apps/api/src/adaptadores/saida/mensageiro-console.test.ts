import { describe, expect, it } from 'vitest';
import { MensageiroConsole } from './mensageiro-console';

describe('MensageiroConsole', () => {
  it('registra o envio no log sem o conteúdo da mensagem (LGPD)', async () => {
    const linhas: string[] = [];
    const mensageiro = new MensageiroConsole((m) => linhas.push(m));
    const texto = 'Seu CPF 529.982.247-25 foi recebido';
    await mensageiro.enviarTexto('5565999990001', texto);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toContain(`mensagem de ${texto.length} caracteres`);
    expect(linhas[0]).not.toContain('529.982.247-25');
    expect(linhas[0]).not.toContain('5565999990001');
    expect(mensageiro.historico).toHaveLength(1);
  });
});
