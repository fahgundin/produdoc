import type {
  AcrescentarItemAoChecklist,
  AlterarItemDoChecklist,
  DispensarItemDoChecklist,
  MontarChecklistDaFicha,
  ReativarItemDoChecklist,
} from '@produdoc/aplicacao';
import {
  AcrescentarItemEntradaSchema,
  AlterarItemEntradaSchema,
  DispensarItemEntradaSchema,
  MontarChecklistEntradaSchema,
} from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { paraDetalhe } from './mapeadores';
import { semVazios } from './sem-vazios';
import { atorDe } from './sessao';

export interface CasosDeUsoDoChecklist {
  montarChecklist: MontarChecklistDaFicha;
  acrescentarItem: AcrescentarItemAoChecklist;
  alterarItem: AlterarItemDoChecklist;
  dispensarItem: DispensarItemDoChecklist;
  reativarItem: ReativarItemDoChecklist;
}

const ParamsDaFicha = z.object({ id: z.string() });
const ParamsDoItem = z.object({ id: z.string(), itemId: z.string() });

/**
 * Adaptador de entrada do checklist próprio de cada ficha. Toda rota abre a ficha pelo caso de uso,
 * então vale a visibilidade por instituição (ficha de outra instituição responde 404).
 * Registrar SEMPRE dentro do escopo protegido por `exigirSessao` (ver composicao.ts).
 */
export function rotasDoChecklist(app: FastifyInstance, casos: CasosDeUsoDoChecklist) {
  app.post('/fichas/:id/checklist/montagem', async (req) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const entrada = MontarChecklistEntradaSchema.parse(req.body ?? {});
    return paraDetalhe(
      await casos.montarChecklist.executar({
        ator: atorDe(req),
        fichaId: id,
        ...semVazios(entrada),
      }),
    );
  });

  app.post('/fichas/:id/checklist/itens', async (req, resposta) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const entrada = AcrescentarItemEntradaSchema.parse(req.body);
    const base = { ator: atorDe(req), fichaId: id };
    const ficha = await casos.acrescentarItem.executar(
      'requisitoId' in entrada
        ? { ...base, requisitoId: entrada.requisitoId }
        : { ...base, avulso: semVazios(entrada) as never },
    );
    return resposta.status(201).send(paraDetalhe(ficha));
  });

  app.put('/fichas/:id/checklist/itens/:itemId', async (req) => {
    const { id, itemId } = ParamsDoItem.parse(req.params);
    const mudancas = AlterarItemEntradaSchema.parse(req.body);
    return paraDetalhe(
      await casos.alterarItem.executar({
        ator: atorDe(req),
        fichaId: id,
        itemId,
        mudancas: semVazios(mudancas),
      }),
    );
  });

  app.put('/fichas/:id/checklist/itens/:itemId/dispensa', async (req) => {
    const { id, itemId } = ParamsDoItem.parse(req.params);
    const { motivo } = DispensarItemEntradaSchema.parse(req.body);
    return paraDetalhe(
      await casos.dispensarItem.executar({ ator: atorDe(req), fichaId: id, itemId, motivo }),
    );
  });

  app.delete('/fichas/:id/checklist/itens/:itemId/dispensa', async (req) => {
    const { id, itemId } = ParamsDoItem.parse(req.params);
    return paraDetalhe(
      await casos.reativarItem.executar({ ator: atorDe(req), fichaId: id, itemId }),
    );
  });
}
