import { describe, expect, it } from 'vitest';
import {
  ATORES,
  ConsentimentoFixo,
  ConsultaDeEmbargosFixa,
  PoliticaDeEmbargoFixa,
} from '../testes/dubles';
import { INSTANTE, cenario, novaFicha } from '../testes/cenario';
import { ChecarEmbargoDaFicha } from './checar-embargo';

const ator = ATORES.tecnicaDaCooperativa;
const CPF_LIMPO = '52998224725'; // CPF de teste válido
const CPF_COM_EMBARGO = '11144477735'; // CPF de teste válido

const montar = async (
  opcoes: {
    consentidas?: string[];
    indisponivel?: boolean;
    ligada?: boolean;
    recusadas?: string[];
    termos?: { numero: string; data?: string }[];
  } = {},
) => {
  const { repositorio, relogio, acesso, trilha } = cenario();
  for (const [id, telefone, cpf] of [
    ['limpa', '65999990001', CPF_LIMPO],
    ['embargada', '65999990002', CPF_COM_EMBARGO],
    ['sem-cpf', '65999990003', undefined],
  ] as const) {
    const f = novaFicha({ id, telefone, ...(cpf ? { cpf } : {}) });
    f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', INSTANTE);
    await repositorio.salvar(f);
  }
  const consulta = new ConsultaDeEmbargosFixa(
    {
      [CPF_COM_EMBARGO]: [
        { numero: '569404-E', data: '2025-01-10', uf: 'MT', municipio: 'Poconé' },
        { numero: '9P6RV2KM', data: '2026-11-26' },
        { numero: '777' },
      ],
      ...(opcoes.termos ? { [CPF_LIMPO]: opcoes.termos } : {}),
    },
    '2026-11-27',
    !opcoes.indisponivel,
  );
  const caso = new ChecarEmbargoDaFicha(
    acesso,
    repositorio,
    consulta,
    new ConsentimentoFixo(opcoes.consentidas),
    relogio,
    new PoliticaDeEmbargoFixa(opcoes.ligada, opcoes.recusadas),
  );
  return { repositorio, trilha, consulta, caso };
};

const doc = async (repositorio: Awaited<ReturnType<typeof montar>>['repositorio'], id: string) =>
  (await repositorio.buscarPorId(id))?.checklist.item('consulta-embargo');

describe('ChecarEmbargoDaFicha (acionada pelo intermediário)', () => {
  it('sem embargo: documento conferido, com a data da base no resultado e na observação', async () => {
    const { repositorio, trilha, caso } = await montar();
    const r = await caso.executar({ ator, fichaId: 'limpa' });
    expect(r.situacao).toBe('conferido');
    expect(r.dataDaBase).toBe('2026-11-27');
    expect(r.termos).toEqual([]);
    const d = await doc(repositorio, 'limpa');
    expect(d?.situacao).toBe('conferido');
    expect(d?.observacao).toContain('2026-11-27');
    expect(trilha.registros.map((x) => x.acao)).toEqual(['alterou']);
  });

  it('o histórico do checklist registra o usuário que acionou a checagem', async () => {
    const { repositorio, caso } = await montar();
    await caso.executar({ ator, fichaId: 'limpa' });
    expect((await repositorio.buscarPorId('limpa'))?.checklist.historico.at(-1)).toMatchObject({
      tipo: 'situacao-alterada',
      itemId: 'consulta-embargo',
      autor: 'tec-coop',
    });
  });

  it('com embargo: documento irregular com número do termo, data do termo e data da base', async () => {
    const { repositorio, caso } = await montar();
    const r = await caso.executar({ ator, fichaId: 'embargada' });
    expect(r.situacao).toBe('irregular');
    expect(r.termos.map((t) => t.numero)).toEqual(['569404-E', '9P6RV2KM', '777']);
    const d = await doc(repositorio, 'embargada');
    expect(d?.situacao).toBe('irregular');
    expect(d?.observacao).toContain('569404-E (2025-01-10)');
    expect(d?.observacao).toContain('9P6RV2KM');
    expect(d?.observacao).toContain('777');
    expect(d?.observacao).toContain('2026-11-27');
  });

  it('consulta pelo CPF da ficha (sem formatação)', async () => {
    const { consulta, caso } = await montar();
    await caso.executar({ ator, fichaId: 'limpa' });
    expect(consulta.consultas).toEqual([CPF_LIMPO]);
  });

  it('ficha sem CPF: recusa e não consulta nada', async () => {
    const { consulta, caso } = await montar();
    await expect(caso.executar({ ator, fichaId: 'sem-cpf' })).rejects.toMatchObject({
      codigo: 'CPF_NAO_INFORMADO',
    });
    expect(consulta.consultas).toEqual([]);
  });

  it('ficha de outra instituição responde como inexistente', async () => {
    const { caso } = await montar();
    await expect(
      caso.executar({ ator: ATORES.tecnicoDaEmpaer, fichaId: 'limpa' }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
  });

  it('base indisponível: erro, e o documento não muda', async () => {
    const { repositorio, caso } = await montar({ indisponivel: true });
    await expect(caso.executar({ ator, fichaId: 'limpa' })).rejects.toMatchObject({
      codigo: 'BASE_DE_EMBARGOS_INDISPONIVEL',
    });
    expect((await doc(repositorio, 'limpa'))?.situacao).toBe('pendente');
  });
});

describe('ChecarEmbargoDaFicha (sem operador, exige consentimento)', () => {
  it('sem consentimento registrado: recusa e não consulta', async () => {
    const { consulta, caso } = await montar();
    await expect(caso.executarAutomatica('limpa')).rejects.toMatchObject({
      codigo: 'CONSENTIMENTO_AUSENTE',
    });
    expect(consulta.consultas).toEqual([]);
  });

  it('com consentimento: checa e grava o resultado', async () => {
    const { repositorio, caso } = await montar({ consentidas: ['embargada'] });
    const r = await caso.executarAutomatica('embargada');
    expect(r.situacao).toBe('irregular');
    expect((await doc(repositorio, 'embargada'))?.situacao).toBe('irregular');
  });

  it('ficha inexistente', async () => {
    const { caso } = await montar({ consentidas: ['x'] });
    await expect(caso.executarAutomatica('x')).rejects.toMatchObject({
      codigo: 'FICHA_NAO_ENCONTRADA',
    });
  });
});

describe('ChecarEmbargoDaFicha (política e observação)', () => {
  it('desligada: recusa antes de abrir a ficha, de consultar e de registrar acesso', async () => {
    const { consulta, trilha, caso } = await montar({ ligada: false });
    await expect(caso.executar({ ator, fichaId: 'limpa' })).rejects.toMatchObject({
      codigo: 'CHECAGEM_DE_EMBARGO_DESLIGADA',
    });
    await expect(caso.executarAutomatica('limpa')).rejects.toMatchObject({
      codigo: 'CHECAGEM_DE_EMBARGO_DESLIGADA',
    });
    expect(consulta.consultas).toEqual([]);
    expect(trilha.registros).toEqual([]);
  });

  it('ficha que a política não permite: não consulta nem grava', async () => {
    const { repositorio, trilha, consulta, caso } = await montar({ recusadas: ['limpa'] });
    await expect(caso.executar({ ator, fichaId: 'limpa' })).rejects.toMatchObject({
      codigo: 'CHECAGEM_SO_FICHA_FICTICIA',
    });
    expect(consulta.consultas).toEqual([]);
    // Recusada pela política: nada de "alterou" falso na trilha.
    expect(trilha.registros).toEqual([]);
    expect((await doc(repositorio, 'limpa'))?.situacao).toBe('pendente');
  });

  it('base indisponível e CPF não informado não gravam alterou (nada foi alterado)', async () => {
    const indisponivel = await montar({ indisponivel: true });
    await expect(indisponivel.caso.executar({ ator, fichaId: 'limpa' })).rejects.toMatchObject({
      codigo: 'BASE_DE_EMBARGOS_INDISPONIVEL',
    });
    expect(indisponivel.trilha.registros).toEqual([]);
    const semCpf = await montar();
    await expect(semCpf.caso.executar({ ator, fichaId: 'sem-cpf' })).rejects.toMatchObject({
      codigo: 'CPF_NAO_INFORMADO',
    });
    expect(semCpf.trilha.registros).toEqual([]);
  });

  it('ficha de outra instituição segue 404 (a política não revela que ela existe) e sem trilha', async () => {
    const { trilha, caso } = await montar({ recusadas: ['limpa'] });
    await expect(
      caso.executar({ ator: ATORES.tecnicoDaEmpaer, fichaId: 'limpa' }),
    ).rejects.toMatchObject({ codigo: 'FICHA_NAO_ENCONTRADA' });
    expect(trilha.registros).toEqual([]);
  });

  it('observação cita os 5 termos mais recentes, sem repetir, e "e mais N"', async () => {
    const termos = Array.from({ length: 8 }, (_, i) => ({
      numero: `T${i}`,
      data: `2026-0${i + 1}-01`,
    }));
    const { repositorio, caso } = await montar({ termos: [...termos, termos[0]!] });
    const r = await caso.executar({ ator, fichaId: 'limpa' });
    expect(r.termos).toHaveLength(9); // a resposta traz tudo
    const obs = (await doc(repositorio, 'limpa'))?.observacao ?? '';
    expect(obs).toContain('T7 (2026-08-01), T6');
    expect(obs).toContain('e mais 3');
    expect(obs).not.toContain('T0');
  });
});
