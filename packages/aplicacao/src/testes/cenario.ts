import { FichaFamilia, catalogoInicialDeMT, type DadosNovaFicha } from '@produdoc/dominio';
import { AcessoAFichas } from '../acesso';
import { CarregarCatalogoInicial } from '../casos-de-uso/carregar-catalogo-inicial';
import { MontadorDeChecklist } from '../montador-de-checklist';
import {
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  RepositorioDeRequisitosEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from './dubles';

export const INSTANTE = new Date('2026-11-28T12:00:00Z');

/** Ficha já com o checklist do modelo inicial de MT (os 7 documentos), como nasce em produção. */
export const novaFicha = (extra: Partial<DadosNovaFicha> & { id: string; telefone: string }) => {
  const ficha = FichaFamilia.criar({
    nomeResponsavel: `Família ${extra.id}`,
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'painel',
    agora: INSTANTE,
    ...extra,
  });
  const { requisitos, modelo } = catalogoInicialDeMT(INSTANTE);
  ficha.montarChecklist(modelo, requisitos, INSTANTE);
  return ficha;
};

/** Catálogo em memória já com o seed do modelo inicial de MT. */
export async function catalogoComSeed(relogio = new RelogioFixo(INSTANTE)) {
  const catalogo = new RepositorioDeRequisitosEmMemoria();
  await new CarregarCatalogoInicial(catalogo, relogio).executar();
  return catalogo;
}

/** Repositório, trilha, relógio e acesso já ligados, para testes de casos de uso do painel. */
export function cenario() {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const trilha = new TrilhaDeAuditoriaEmMemoria();
  const relogio = new RelogioFixo(new Date('2026-11-29T12:00:00Z'));
  return { repositorio, trilha, relogio, acesso: new AcessoAFichas(repositorio, trilha, relogio) };
}

/** `cenario()` mais o catálogo com seed e o montador de checklist. */
export async function cenarioComCatalogo() {
  const base = cenario();
  const catalogo = await catalogoComSeed();
  return { ...base, catalogo, montador: new MontadorDeChecklist(catalogo) };
}
