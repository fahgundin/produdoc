import type {
  AssumirLead,
  AtribuirLead,
  DescartarLead,
  ListarColegas,
  ListarLeads,
} from '@produdoc/aplicacao';
import {
  AtribuirLeadEntradaSchema,
  DescartarLeadEntradaSchema,
  type ListaDeColegasDto,
  type ListaDeLeadsDto,
} from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { paraDetalhe, paraLead } from './mapeadores';
import { atorDe } from './sessao';

export interface CasosDeUsoDosLeads {
  listarLeads: ListarLeads;
  assumirLead: AssumirLead;
  atribuirLead: AtribuirLead;
  descartarLead: DescartarLead;
  listarColegas: ListarColegas;
}

const ParamsDoLead = z.object({ id: z.string() });

/** Caixa de leads do painel. Registrar SEMPRE dentro do escopo protegido por `exigirSessao`. */
export function rotasDeLeads(app: FastifyInstance, casos: CasosDeUsoDosLeads) {
  app.get('/leads', async (req) => {
    const { diasParaAlerta, itens } = await casos.listarLeads.executar(atorDe(req));
    return { diasParaAlerta, itens: itens.map(paraLead) } satisfies ListaDeLeadsDto;
  });

  app.post('/leads/:id/assumir', async (req) => {
    const { id } = ParamsDoLead.parse(req.params);
    return paraDetalhe(await casos.assumirLead.executar(atorDe(req), id));
  });

  app.post('/leads/:id/atribuicao', async (req) => {
    const { id } = ParamsDoLead.parse(req.params);
    const { intermediarioId } = AtribuirLeadEntradaSchema.parse(req.body);
    return paraDetalhe(await casos.atribuirLead.executar(atorDe(req), id, intermediarioId));
  });

  app.post('/leads/:id/descartar', async (req) => {
    const { id } = ParamsDoLead.parse(req.params);
    const { motivo } = DescartarLeadEntradaSchema.parse(req.body);
    return paraDetalhe(await casos.descartarLead.executar(atorDe(req), id, motivo));
  });

  app.get('/colegas', async (req) => {
    const colegas = await casos.listarColegas.executar(atorDe(req));
    return { itens: colegas.map(({ id, nome }) => ({ id, nome })) } satisfies ListaDeColegasDto;
  });
}
