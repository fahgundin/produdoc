import type {
  AlterarImpedimento,
  ConsultarResumoDeImpedimentos,
  MudarEstadoDoImpedimento,
  RegistrarImpedimento,
} from '@produdoc/aplicacao';
import {
  AlterarImpedimentoEntradaSchema,
  MudarEstadoDoImpedimentoEntradaSchema,
  RegistrarImpedimentoEntradaSchema,
} from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { paraDetalhe } from './mapeadores';
import { paraResumoDeImpedimentos } from './mapeadores-impedimentos';
import { semVazios } from './sem-vazios';
import { atorDe } from './sessao';

export interface CasosDeUsoDosImpedimentos {
  registrarImpedimento: RegistrarImpedimento;
  alterarImpedimento: AlterarImpedimento;
  mudarEstadoDoImpedimento: MudarEstadoDoImpedimento;
  resumoDeImpedimentos: ConsultarResumoDeImpedimentos;
}

const ParamsDaFicha = z.object({ id: z.string() });
const ParamsDoImpedimento = z.object({ id: z.string(), impedimentoId: z.string() });

/**
 * Adaptador de entrada dos impedimentos além da documentação (#76). O autor é sempre o usuário da
 * sessão. Registrar SEMPRE dentro do escopo protegido por `exigirSessao` (ver composicao.ts).
 */
export function rotasDeImpedimentos(app: FastifyInstance, casos: CasosDeUsoDosImpedimentos) {
  app.post('/fichas/:id/impedimentos', async (req, resposta) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const entrada = RegistrarImpedimentoEntradaSchema.parse(req.body);
    const ficha = await casos.registrarImpedimento.executar({
      ator: atorDe(req),
      fichaId: id,
      ...semVazios(entrada),
    });
    return resposta.status(201).send(paraDetalhe(ficha));
  });

  app.put('/fichas/:id/impedimentos/:impedimentoId', async (req) => {
    const { id, impedimentoId } = ParamsDoImpedimento.parse(req.params);
    const mudancas = AlterarImpedimentoEntradaSchema.parse(req.body);
    return paraDetalhe(
      await casos.alterarImpedimento.executar({
        ator: atorDe(req),
        fichaId: id,
        impedimentoId,
        mudancas: semVazios(mudancas),
      }),
    );
  });

  app.put('/fichas/:id/impedimentos/:impedimentoId/estado', async (req) => {
    const { id, impedimentoId } = ParamsDoImpedimento.parse(req.params);
    const entrada = MudarEstadoDoImpedimentoEntradaSchema.parse(req.body);
    return paraDetalhe(
      await casos.mudarEstadoDoImpedimento.executar({
        ator: atorDe(req),
        fichaId: id,
        impedimentoId,
        ...semVazios(entrada),
      }),
    );
  });

  app.get('/fichas/:id/impedimentos/resumo', async (req) => {
    const { id } = ParamsDaFicha.parse(req.params);
    return paraResumoDeImpedimentos(await casos.resumoDeImpedimentos.executar(atorDe(req), id));
  });
}
