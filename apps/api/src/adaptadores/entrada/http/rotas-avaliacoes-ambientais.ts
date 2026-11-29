import type {
  ConsultarResumoDasAvaliacoesAmbientais,
  ListarAvaliacoesAmbientais,
  RegistrarAvaliacaoAmbiental,
  RegistrarVerificacaoAmbiental,
} from '@produdoc/aplicacao';
import {
  RegistrarAvaliacaoAmbientalEntradaSchema,
  RegistrarVerificacaoAmbientalEntradaSchema,
} from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  paraAvaliacaoAmbiental,
  paraResumoDasAvaliacoesAmbientais,
} from './mapeadores-avaliacoes-ambientais';
import { semVazios } from './sem-vazios';
import { atorDe } from './sessao';

export interface CasosDeUsoDasAvaliacoesAmbientais {
  registrarAvaliacaoAmbiental: RegistrarAvaliacaoAmbiental;
  registrarVerificacaoAmbiental: RegistrarVerificacaoAmbiental;
  listarAvaliacoesAmbientais: ListarAvaliacoesAmbientais;
  resumoDasAvaliacoesAmbientais: ConsultarResumoDasAvaliacoesAmbientais;
}

const ParamsDaFicha = z.object({ id: z.string() });
const ParamsDaAvaliacao = z.object({ id: z.string(), avaliacaoId: z.string() });

/**
 * Adaptador de entrada das avaliações ambientais por imóvel (#85). O autor é sempre o usuário da
 * sessão. Registrar SEMPRE dentro do escopo protegido por `exigirSessao` (ver composicao.ts).
 */
export function rotasDeAvaliacoesAmbientais(
  app: FastifyInstance,
  casos: CasosDeUsoDasAvaliacoesAmbientais,
) {
  app.post('/fichas/:id/avaliacoes-ambientais', async (req, resposta) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const { imovel } = RegistrarAvaliacaoAmbientalEntradaSchema.parse(req.body);
    const avaliacao = await casos.registrarAvaliacaoAmbiental.executar({
      ator: atorDe(req),
      fichaId: id,
      imovel: semVazios(imovel),
    });
    return resposta.status(201).send(paraAvaliacaoAmbiental(avaliacao));
  });

  app.post('/fichas/:id/avaliacoes-ambientais/:avaliacaoId/verificacoes', async (req, resposta) => {
    const { id, avaliacaoId } = ParamsDaAvaliacao.parse(req.params);
    const { consultadoEm, ...entrada } = RegistrarVerificacaoAmbientalEntradaSchema.parse(req.body);
    const { avaliacao } = await casos.registrarVerificacaoAmbiental.executar({
      ator: atorDe(req),
      fichaId: id,
      avaliacaoId,
      ...semVazios(entrada),
      consultadoEm: new Date(consultadoEm),
    });
    return resposta.status(201).send(paraAvaliacaoAmbiental(avaliacao));
  });

  app.get('/fichas/:id/avaliacoes-ambientais', async (req) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const avaliacoes = await casos.listarAvaliacoesAmbientais.executar(atorDe(req), id);
    return { avaliacoes: avaliacoes.map(paraAvaliacaoAmbiental) };
  });

  app.get('/fichas/:id/avaliacoes-ambientais/resumo', async (req) => {
    const { id } = ParamsDaFicha.parse(req.params);
    return paraResumoDasAvaliacoesAmbientais(
      await casos.resumoDasAvaliacoesAmbientais.executar(atorDe(req), id),
    );
  });
}
