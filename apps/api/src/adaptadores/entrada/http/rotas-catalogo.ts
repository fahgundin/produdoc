import type {
  AlterarSituacaoDoModelo,
  AlterarSituacaoDoRequisito,
  CadastrarModelo,
  CadastrarRequisito,
  ConsultarModelo,
  ConsultarRequisito,
  ListarModelos,
  ListarRequisitos,
  PreverAplicabilidade,
  RevisarModelo,
  RevisarRequisito,
} from '@produdoc/aplicacao';
import {
  AlterarSituacaoEntradaSchema,
  CriarModeloEntradaSchema,
  CriarRequisitoEntradaSchema,
  FiltroDeModelosSchema,
  FiltroDeRequisitosSchema,
  PreverAplicabilidadeEntradaSchema,
  PrevisaoDeAplicabilidadeSchema,
  RevisarModeloEntradaSchema,
  RevisarRequisitoEntradaSchema,
  type ListaDeModelosDto,
  type ListaDeRequisitosDto,
} from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { paraModelo, paraRequisito } from './mapeadores-checklist';
import { semVazios } from './sem-vazios';
import { atorDe } from './sessao';

export interface CasosDeUsoDoCatalogo {
  cadastrarRequisito: CadastrarRequisito;
  revisarRequisito: RevisarRequisito;
  situacaoDoRequisito: AlterarSituacaoDoRequisito;
  listarRequisitos: ListarRequisitos;
  preverAplicabilidade: PreverAplicabilidade;
  consultarRequisito: ConsultarRequisito;
  cadastrarModelo: CadastrarModelo;
  revisarModelo: RevisarModelo;
  situacaoDoModelo: AlterarSituacaoDoModelo;
  listarModelos: ListarModelos;
  consultarModelo: ConsultarModelo;
}

const Id = z.object({ id: z.string() });

/** `regras` com chaves `undefined` removidas (exactOptionalPropertyTypes). */
const regrasLimpas = <R extends object>(regras: R[] | undefined) =>
  regras ? { regras: regras.map(semVazios) } : {};

/**
 * Adaptador de entrada do catálogo de requisitos e modelos de checklist. Leitura para qualquer
 * intermediário; escrita só para o administrador (a regra mora nos casos de uso).
 * Registrar SEMPRE dentro do escopo protegido por `exigirSessao` (ver composicao.ts).
 */
export function rotasDoCatalogo(app: FastifyInstance, casos: CasosDeUsoDoCatalogo) {
  app.get('/requisitos', async (req) => {
    const filtro = FiltroDeRequisitosSchema.parse(req.query);
    const itens = await casos.listarRequisitos.executar(semVazios(filtro));
    return { itens: itens.map(paraRequisito) } satisfies ListaDeRequisitosDto;
  });

  app.post('/requisitos', async (req, resposta) => {
    const { regras, descricao, ...resto } = CriarRequisitoEntradaSchema.parse(req.body);
    const requisito = await casos.cadastrarRequisito.executar({
      ator: atorDe(req),
      ...semVazios(resto),
      descricao: descricao ?? '',
      regras: regras?.map(semVazios) ?? [],
    } as Parameters<CadastrarRequisito['executar']>[0]);
    return resposta.status(201).send(paraRequisito(requisito));
  });

  app.post('/requisitos/previsao-de-aplicabilidade', async (req) => {
    const { regras, regrasAnteriores } = PreverAplicabilidadeEntradaSchema.parse(req.body);
    const previsao = await casos.preverAplicabilidade.executar(
      atorDe(req),
      regras.map(semVazios),
      regrasAnteriores?.map(semVazios),
    );
    return PrevisaoDeAplicabilidadeSchema.parse(previsao);
  });

  app.get('/requisitos/:id', async (req) => {
    const { id } = Id.parse(req.params);
    return paraRequisito(await casos.consultarRequisito.executar(id));
  });

  app.put('/requisitos/:id', async (req) => {
    const { id } = Id.parse(req.params);
    const { regras, ...resto } = RevisarRequisitoEntradaSchema.parse(req.body);
    const requisito = await casos.revisarRequisito.executar({
      ator: atorDe(req),
      id,
      mudancas: { ...semVazios(resto), ...regrasLimpas(regras) },
    } as Parameters<RevisarRequisito['executar']>[0]);
    return paraRequisito(requisito);
  });

  app.put('/requisitos/:id/situacao', async (req) => {
    const { id } = Id.parse(req.params);
    const { situacao } = AlterarSituacaoEntradaSchema.parse(req.body);
    return paraRequisito(
      await casos.situacaoDoRequisito.executar({ ator: atorDe(req), id, situacao }),
    );
  });

  app.get('/modelos-de-checklist', async (req) => {
    const filtro = FiltroDeModelosSchema.parse(req.query);
    const itens = await casos.listarModelos.executar(semVazios(filtro));
    return { itens: itens.map(paraModelo) } satisfies ListaDeModelosDto;
  });

  app.post('/modelos-de-checklist', async (req, resposta) => {
    const { descricao, ...resto } = CriarModeloEntradaSchema.parse(req.body);
    const modelo = await casos.cadastrarModelo.executar({
      ator: atorDe(req),
      ...semVazios(resto),
      descricao: descricao ?? '',
    });
    return resposta.status(201).send(paraModelo(modelo));
  });

  app.get('/modelos-de-checklist/:id', async (req) => {
    const { id } = Id.parse(req.params);
    return paraModelo(await casos.consultarModelo.executar(id));
  });

  app.put('/modelos-de-checklist/:id', async (req) => {
    const { id } = Id.parse(req.params);
    const mudancas = RevisarModeloEntradaSchema.parse(req.body);
    return paraModelo(
      await casos.revisarModelo.executar({
        ator: atorDe(req),
        id,
        mudancas: semVazios(mudancas),
      }),
    );
  });

  app.put('/modelos-de-checklist/:id/situacao', async (req) => {
    const { id } = Id.parse(req.params);
    const { situacao } = AlterarSituacaoEntradaSchema.parse(req.body);
    return paraModelo(await casos.situacaoDoModelo.executar({ ator: atorDe(req), id, situacao }));
  });
}
