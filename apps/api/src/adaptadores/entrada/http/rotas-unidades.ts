import type {
  AtualizarUnidade,
  BuscarUnidadesExternas,
  CadastrarUnidade,
  ConsultarUnidade,
  IndicarUnidadesParaPendencia,
  ListarUnidades,
  PublicarUnidade,
  RetirarUnidade,
} from '@produdoc/aplicacao';
import type { DadosDaUnidade } from '@produdoc/dominio';
import {
  BuscaExternaDeUnidadesEntradaSchema,
  DadosDaUnidadeEntradaSchema,
  FiltroDeUnidadesSchema,
  RetirarUnidadeEntradaSchema,
  type ListaDeUnidadesDto,
} from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { paraIndicacao, paraResultadoDaBusca, paraUnidade } from './mapeadores-unidades';
import { semVazios } from './sem-vazios';
import { atorDe } from './sessao';

export interface CasosDeUsoDasUnidades {
  cadastrarUnidade: CadastrarUnidade;
  atualizarUnidade: AtualizarUnidade;
  publicarUnidade: PublicarUnidade;
  retirarUnidade: RetirarUnidade;
  listarUnidades: ListarUnidades;
  consultarUnidade: ConsultarUnidade;
  buscarUnidadesExternas: BuscarUnidadesExternas;
  indicarUnidades: IndicarUnidadesParaPendencia;
}

const Id = z.object({ id: z.string() });
const IdDoItem = z.object({ id: z.string(), itemId: z.string() });

/** Contrato → domínio: opcionais ausentes viram lista vazia ou falso; chaves `undefined` saem. */
const paraDados = ({
  contatos,
  atendimentoRemoto,
  ...resto
}: z.infer<typeof DadosDaUnidadeEntradaSchema>): DadosDaUnidade => ({
  ...semVazios(resto),
  contatos: contatos ?? [],
  atendimentoRemoto: atendimentoRemoto ?? false,
});

/**
 * Adaptador de entrada das unidades de atendimento (#55). Leitura para qualquer intermediário;
 * escrita e busca externa só para o administrador (a regra mora nos casos de uso). A indicação para
 * um item da ficha respeita a visibilidade por instituição. Registrar SEMPRE dentro do escopo
 * protegido por `exigirSessao` (ver composicao.ts).
 */
export function rotasDasUnidades(app: FastifyInstance, casos: CasosDeUsoDasUnidades) {
  app.get('/unidades-de-atendimento', async (req) => {
    const filtro = FiltroDeUnidadesSchema.parse(req.query);
    const itens = await casos.listarUnidades.executar(semVazios(filtro));
    return { itens: itens.map(paraUnidade) } satisfies ListaDeUnidadesDto;
  });

  app.post('/unidades-de-atendimento', async (req, resposta) => {
    const dados = paraDados(DadosDaUnidadeEntradaSchema.parse(req.body));
    const unidade = await casos.cadastrarUnidade.executar({ ator: atorDe(req), dados });
    return resposta.status(201).send(paraUnidade(unidade));
  });

  app.post('/unidades-de-atendimento/busca-externa', async (req) => {
    const { requisitoId, municipio } = BuscaExternaDeUnidadesEntradaSchema.parse(req.body);
    return paraResultadoDaBusca(
      await casos.buscarUnidadesExternas.executar({ ator: atorDe(req), requisitoId, municipio }),
    );
  });

  app.get('/unidades-de-atendimento/:id', async (req) => {
    const { id } = Id.parse(req.params);
    return paraUnidade(await casos.consultarUnidade.executar(id));
  });

  app.put('/unidades-de-atendimento/:id', async (req) => {
    const { id } = Id.parse(req.params);
    const dados = paraDados(DadosDaUnidadeEntradaSchema.parse(req.body));
    return paraUnidade(await casos.atualizarUnidade.executar({ ator: atorDe(req), id, dados }));
  });

  app.post('/unidades-de-atendimento/:id/publicacao', async (req) => {
    const { id } = Id.parse(req.params);
    return paraUnidade(await casos.publicarUnidade.executar({ ator: atorDe(req), id }));
  });

  app.post('/unidades-de-atendimento/:id/retirada', async (req) => {
    const { id } = Id.parse(req.params);
    const { motivo } = RetirarUnidadeEntradaSchema.parse(req.body);
    return paraUnidade(await casos.retirarUnidade.executar({ ator: atorDe(req), id, motivo }));
  });

  app.get('/fichas/:id/checklist/itens/:itemId/unidades-de-atendimento', async (req) => {
    const { id, itemId } = IdDoItem.parse(req.params);
    return paraIndicacao(
      await casos.indicarUnidades.executar({ ator: atorDe(req), fichaId: id, itemId }),
    );
  });
}
