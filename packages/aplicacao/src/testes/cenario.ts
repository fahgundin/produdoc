import { FichaFamilia, type DadosNovaFicha } from '@produdoc/dominio';
import { AcessoAFichas } from '../acesso';
import { RelogioFixo, RepositorioDeFichasEmMemoria, TrilhaDeAuditoriaEmMemoria } from './dubles';

export const INSTANTE = new Date('2026-11-28T12:00:00Z');

export const novaFicha = (extra: Partial<DadosNovaFicha> & { id: string; telefone: string }) =>
  FichaFamilia.criar({
    nomeResponsavel: `Família ${extra.id}`,
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'painel',
    agora: INSTANTE,
    ...extra,
  });

/** Repositório, trilha, relógio e acesso já ligados, para testes de casos de uso do painel. */
export function cenario() {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const trilha = new TrilhaDeAuditoriaEmMemoria();
  const relogio = new RelogioFixo(new Date('2026-11-29T12:00:00Z'));
  return { repositorio, trilha, relogio, acesso: new AcessoAFichas(repositorio, trilha, relogio) };
}
