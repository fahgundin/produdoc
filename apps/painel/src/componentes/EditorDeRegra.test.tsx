// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import {
  EditorDeRegra,
  UFS,
  converterRegra,
  legendaDaFaixa,
  rascunhoDeRegra,
  resumoDaRegra,
} from './EditorDeRegra';

afterEach(cleanup);

function Exemplo({ aoMudar }: { aoMudar: (dto: ReturnType<typeof converterRegra>) => void }) {
  const [regra, setRegra] = useState(rascunhoDeRegra());
  aoMudar(converterRegra(regra));
  return (
    <EditorDeRegra
      indice={0}
      regra={regra}
      erros={{}}
      aoAlterar={(m) => setRegra((r) => ({ ...r, ...m }))}
      aoRemover={() => undefined}
    />
  );
}

it('mostra opções com rótulos legíveis e "qualquer" enquanto nada está marcado', () => {
  render(<Exemplo aoMudar={() => undefined} />);
  expect(screen.getByLabelText('Pecuária de leite')).toBeTruthy();
  expect(screen.getByLabelText('Arrendada')).toBeTruthy();
  expect(screen.queryByText('pecuaria-de-leite')).toBeNull();
  expect(screen.getAllByText('(qualquer)').length).toBe(3);
  expect(UFS.length).toBe(27);
});

it('marca opções sem digitar e só envia os critérios marcados', () => {
  let dto = {};
  render(<Exemplo aoMudar={(d) => (dto = d)} />);
  expect(dto).toEqual({});
  fireEvent.click(screen.getByLabelText('Arrendada'));
  fireEvent.click(screen.getByLabelText('Parceria'));
  fireEvent.click(screen.getByLabelText('Pecuária de leite'));
  fireEvent.click(screen.getByLabelText('MT'));
  expect(dto).toEqual({
    tiposDePosse: ['arrendada', 'parceria'],
    atividades: ['pecuaria-de-leite'],
    ufs: ['MT'],
  });
  fireEvent.click(screen.getByLabelText('Parceria'));
  expect(dto).toMatchObject({ tiposDePosse: ['arrendada'] });
  fireEvent.click(screen.getByLabelText('Arrendada'));
  expect(dto).not.toHaveProperty('tiposDePosse');
});

it('explica a faixa de área e resume a regra em uma frase', () => {
  let dto = {};
  render(<Exemplo aoMudar={(d) => (dto = d)} />);
  expect(screen.getByText('Qualquer área.')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('A partir de (ha, inclusive)'), {
    target: { value: '0' },
  });
  fireEvent.change(screen.getByLabelText('Até (ha, não inclusive)'), { target: { value: '50' } });
  expect(screen.getByText('Atende fichas de 0 ha até menos de 50 ha.')).toBeTruthy();
  expect(dto).toEqual({ areaMinimaHectares: 0, areaMaximaHectares: 50 });
});

it('mantém municípios e linhas de crédito como texto separado por vírgula', () => {
  let dto = {};
  render(<Exemplo aoMudar={(d) => (dto = d)} />);
  fireEvent.change(screen.getByLabelText('Municípios'), {
    target: { value: 'Cuiabá, Várzea Grande' },
  });
  fireEvent.change(screen.getByLabelText('Linhas de crédito'), {
    target: { value: 'pronaf-custeio' },
  });
  expect(dto).toEqual({
    municipios: ['Cuiabá', 'Várzea Grande'],
    linhasDeCredito: ['pronaf-custeio'],
  });
});

it('carrega uma regra existente e devolve o mesmo DTO', () => {
  const regra = {
    tiposDePosse: ['arrendada' as const],
    ufs: ['MT'],
    areaMaximaHectares: 50,
  };
  expect(converterRegra(rascunhoDeRegra(regra))).toEqual(regra);
});

it('resume a regra em frase e avisa quando não há critério', () => {
  expect(
    resumoDaRegra({
      tiposDePosse: ['arrendada', 'parceria'],
      atividades: ['pecuaria-de-leite'],
      ufs: ['MT'],
      areaMaximaHectares: 50,
    }),
  ).toBe(
    'Vale para fichas: posse arrendada ou parceria; com pecuária de leite; em MT; com menos de 50 ha.',
  );
  expect(resumoDaRegra({})).toContain('Nenhum critério preenchido');
  expect(legendaDaFaixa(10)).toBe('Atende fichas com 10 ha ou mais.');
});
