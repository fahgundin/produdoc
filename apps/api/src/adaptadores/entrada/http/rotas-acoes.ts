import type {
  AlterarAcaoDeRegularizacao,
  ConsultarAndamentoDasAcoes,
  CriarAcaoDeRegularizacao,
  MudarEstadoDaAcao,
} from '@produdoc/aplicacao';
import {
  AlterarAcaoEntradaSchema,
  CriarAcaoEntradaSchema,
  MudarEstadoDaAcaoEntradaSchema,
} from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { paraDetalhe } from './mapeadores';
import { paraAndamento } from './mapeadores-acoes';
import { semVazios } from './sem-vazios';
import { atorDe } from './sessao';

export interface CasosDeUsoDasAcoes {
  criarAcao: CriarAcaoDeRegularizacao;
  alterarAcao: AlterarAcaoDeRegularizacao;
  mudarEstadoDaAcao: MudarEstadoDaAcao;
  andamentoDasAcoes: ConsultarAndamentoDasAcoes;
}

const ParamsDaFicha = z.object({ id: z.string() });
const ParamsDaAcao = z.object({ id: z.string(), acaoId: z.string() });

/**
 * Adaptador de entrada das ações de regularização (#57). O autor é sempre o usuário da sessão.
 * Registrar SEMPRE dentro do escopo protegido por `exigirSessao` (ver composicao.ts).
 */
export function rotasDeAcoes(app: FastifyInstance, casos: CasosDeUsoDasAcoes) {
  app.post('/fichas/:id/acoes', async (req, resposta) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const entrada = CriarAcaoEntradaSchema.parse(req.body);
    const ficha = await casos.criarAcao.executar({
      ator: atorDe(req),
      fichaId: id,
      ...semVazios(entrada),
    });
    return resposta.status(201).send(paraDetalhe(ficha));
  });

  app.put('/fichas/:id/acoes/:acaoId', async (req) => {
    const { id, acaoId } = ParamsDaAcao.parse(req.params);
    const mudancas = AlterarAcaoEntradaSchema.parse(req.body);
    return paraDetalhe(
      await casos.alterarAcao.executar({
        ator: atorDe(req),
        fichaId: id,
        acaoId,
        mudancas: semVazios(mudancas),
      }),
    );
  });

  app.put('/fichas/:id/acoes/:acaoId/estado', async (req) => {
    const { id, acaoId } = ParamsDaAcao.parse(req.params);
    const entrada = MudarEstadoDaAcaoEntradaSchema.parse(req.body);
    return paraDetalhe(
      await casos.mudarEstadoDaAcao.executar({
        ator: atorDe(req),
        fichaId: id,
        acaoId,
        ...semVazios(entrada),
      }),
    );
  });

  app.get('/fichas/:id/acoes/andamento', async (req) => {
    const { id } = ParamsDaFicha.parse(req.params);
    return paraAndamento(await casos.andamentoDasAcoes.executar(atorDe(req), id));
  });
}
