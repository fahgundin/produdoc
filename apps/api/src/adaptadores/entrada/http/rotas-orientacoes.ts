import type {
  ConsultarOrientacao,
  ConsultarVersaoDaOrientacao,
  CriarOrientacao,
  ListarOrientacoes,
  OrientarPendenciaDaFicha,
  PublicarOrientacao,
  RedigirOrientacao,
  RetirarOrientacao,
} from '@produdoc/aplicacao';
import type { ConteudoDaOrientacao } from '@produdoc/dominio';
import {
  CriarOrientacaoEntradaSchema,
  FiltroDeOrientacoesSchema,
  PublicarOrientacaoEntradaSchema,
  RedigirOrientacaoEntradaSchema,
  RetirarOrientacaoEntradaSchema,
  type ListaDeOrientacoesDto,
  type VersaoHistoricaDaOrientacaoDto,
} from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { paraOrientacao, paraOrientacaoDaPendencia, paraVersao } from './mapeadores-orientacoes';
import { semVazios } from './sem-vazios';
import { atorDe } from './sessao';

export interface CasosDeUsoDasOrientacoes {
  criarOrientacao: CriarOrientacao;
  redigirOrientacao: RedigirOrientacao;
  publicarOrientacao: PublicarOrientacao;
  retirarOrientacao: RetirarOrientacao;
  listarOrientacoes: ListarOrientacoes;
  consultarOrientacao: ConsultarOrientacao;
  consultarVersao: ConsultarVersaoDaOrientacao;
  orientarPendencia: OrientarPendenciaDaFicha;
}

const Id = z.object({ id: z.string() });
const IdEVersao = z.object({ id: z.string(), versao: z.coerce.number().int().positive() });
const IdDoItem = z.object({ id: z.string(), itemId: z.string() });

type ConteudoDaEntrada = z.infer<typeof CriarOrientacaoEntradaSchema>['conteudo'];

/** Contrato → domínio: opcionais ausentes viram lista vazia; chaves `undefined` saem. */
const paraConteudo = ({
  regras,
  documentosNecessarios,
  ...resto
}: ConteudoDaEntrada): ConteudoDaOrientacao =>
  ({
    ...semVazios(resto),
    regras: regras?.map(semVazios) ?? [],
    documentosNecessarios: documentosNecessarios ?? [],
  }) as ConteudoDaOrientacao;

/**
 * Adaptador de entrada das orientações de regularização (#54). Leitura para qualquer intermediário;
 * escrita só para o administrador (a regra mora nos casos de uso). A orientação de um item da ficha
 * respeita a visibilidade por instituição. Registrar SEMPRE dentro do escopo protegido por
 * `exigirSessao` (ver composicao.ts).
 */
export function rotasDasOrientacoes(app: FastifyInstance, casos: CasosDeUsoDasOrientacoes) {
  app.get('/orientacoes', async (req) => {
    const filtro = FiltroDeOrientacoesSchema.parse(req.query);
    const itens = await casos.listarOrientacoes.executar(semVazios(filtro));
    return { itens: itens.map(paraOrientacao) } satisfies ListaDeOrientacoesDto;
  });

  app.post('/orientacoes', async (req, resposta) => {
    const { requisitoId, conteudo } = CriarOrientacaoEntradaSchema.parse(req.body);
    const orientacao = await casos.criarOrientacao.executar({
      ator: atorDe(req),
      requisitoId,
      conteudo: paraConteudo(conteudo),
    });
    return resposta.status(201).send(paraOrientacao(orientacao));
  });

  app.get('/orientacoes/:id', async (req) => {
    const { id } = Id.parse(req.params);
    return paraOrientacao(await casos.consultarOrientacao.executar(id));
  });

  app.put('/orientacoes/:id/rascunho', async (req) => {
    const { id } = Id.parse(req.params);
    const { conteudo } = RedigirOrientacaoEntradaSchema.parse(req.body);
    return paraOrientacao(
      await casos.redigirOrientacao.executar({
        ator: atorDe(req),
        id,
        conteudo: paraConteudo(conteudo),
      }),
    );
  });

  app.post('/orientacoes/:id/publicacao', async (req) => {
    const { id } = Id.parse(req.params);
    const { versao } = PublicarOrientacaoEntradaSchema.parse(req.body);
    return paraOrientacao(
      await casos.publicarOrientacao.executar({ ator: atorDe(req), id, versao }),
    );
  });

  app.post('/orientacoes/:id/retirada', async (req) => {
    const { id } = Id.parse(req.params);
    const { motivo } = RetirarOrientacaoEntradaSchema.parse(req.body);
    return paraOrientacao(
      await casos.retirarOrientacao.executar({ ator: atorDe(req), id, motivo }),
    );
  });

  app.get('/orientacoes/:id/versoes/:versao', async (req) => {
    const { id, versao } = IdEVersao.parse(req.params);
    const r = await casos.consultarVersao.executar(id, versao);
    return {
      orientacaoId: r.orientacao.id,
      requisitoId: r.orientacao.requisitoId,
      ...paraVersao(r.versao),
    } satisfies VersaoHistoricaDaOrientacaoDto;
  });

  app.get('/fichas/:id/checklist/itens/:itemId/orientacao', async (req) => {
    const { id, itemId } = IdDoItem.parse(req.params);
    return paraOrientacaoDaPendencia(
      await casos.orientarPendencia.executar({ ator: atorDe(req), fichaId: id, itemId }),
    );
  });
}
