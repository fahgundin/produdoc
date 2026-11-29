import { FichaFamilia } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { paraDetalhe } from '../src/adaptadores/entrada/http/mapeadores';

describe('relato retido antes do consentimento (#120)', () => {
  it('não sai pela API', () => {
    const agora = new Date('2026-11-28T12:00:00Z');
    const ficha = FichaFamilia.criar({
      id: 'f1',
      nomeResponsavel: 'Agricultor(a)',
      telefone: '5565999990009',
      municipio: '',
      uf: 'MT',
      origem: 'whatsapp',
      agora,
    });
    ficha.reterRelato({ tipo: 'texto', conteudo: 'história que ninguém pode ver' }, agora);
    expect(JSON.stringify(paraDetalhe(ficha))).not.toContain('ninguém pode ver');
  });
});
