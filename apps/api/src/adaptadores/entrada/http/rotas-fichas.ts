import type {
  AtualizarDocumento,
  ConsultarFicha,
  CriarFicha,
  ListarFichas,
} from '@produdoc/aplicacao';
import {
  AtualizarDocumentoEntradaSchema,
  CriarFichaEntradaSchema,
  FiltroDeFichasSchema,
  TipoDeDocumentoSchema,
  type ListaDeFichasDto,
} from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { paraDetalhe, paraResumo } from './mapeadores';

export interface CasosDeUsoDoPainel {
  criarFicha: CriarFicha;
  consultarFicha: ConsultarFicha;
  listarFichas: ListarFichas;
  atualizarDocumento: AtualizarDocumento;
}

/** Adaptador de entrada do painel do intermediário. Valida com os contratos e delega aos casos de uso. */
export function rotasDeFichas(app: FastifyInstance, casos: CasosDeUsoDoPainel) {
  app.get('/fichas', async (req) => {
    const filtro = FiltroDeFichasSchema.parse(req.query);
    const fichas = await casos.listarFichas.executar({
      ...(filtro.uf ? { uf: filtro.uf } : {}),
      ...(filtro.municipio ? { municipio: filtro.municipio } : {}),
    });
    return { itens: fichas.map(paraResumo) } satisfies ListaDeFichasDto;
  });

  app.post('/fichas', async (req, resposta) => {
    const { cpf, ...resto } = CriarFichaEntradaSchema.parse(req.body);
    const ficha = await casos.criarFicha.executar({
      ...resto,
      ...(cpf ? { cpf } : {}),
      origem: 'painel',
    });
    return resposta.status(201).send(paraDetalhe(ficha));
  });

  app.get('/fichas/:id', async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    return paraDetalhe(await casos.consultarFicha.executar(id));
  });

  app.put('/fichas/:id/documentos/:tipo', async (req) => {
    const { id, tipo } = z
      .object({ id: z.string(), tipo: TipoDeDocumentoSchema })
      .parse(req.params);
    const { situacao, observacao } = AtualizarDocumentoEntradaSchema.parse(req.body);
    const ficha = await casos.atualizarDocumento.executar({
      fichaId: id,
      tipo,
      situacao,
      ...(observacao ? { observacao } : {}),
    });
    return paraDetalhe(ficha);
  });
}
