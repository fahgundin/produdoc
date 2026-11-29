import { FichaResumoSchema } from '@produdoc/contratos';
import { FichaFamilia } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { paraResumo } from '../src/adaptadores/entrada/http/mapeadores';

describe('possível lead no contrato (#125)', () => {
  it('o resumo leva os dois selos, e eles sobrevivem à persistência', () => {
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
    ficha.registrarConsentimento({ aceito: true, em: agora, versao: 'v', canal: 'whatsapp' });
    ficha.receberHistoria(agora);
    const resumo = FichaResumoSchema.parse(paraResumo(FichaFamilia.restaurar(ficha.foto())));
    expect(resumo).toMatchObject({ possivelLead: true, interpretandoHistoria: true });
  });
});
