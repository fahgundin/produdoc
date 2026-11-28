import type {
  AtribuirFicha,
  AtualizarDocumento,
  ConfirmarDadoCadastral,
  ConsultarFicha,
  CriarFicha,
  ListarFichas,
  MudarEtapa,
  RegistrarDadoCadastral,
} from '@produdoc/aplicacao';
import {
  AtribuirFichaEntradaSchema,
  AtualizarDocumentoEntradaSchema,
  CriarFichaEntradaSchema,
  FiltroDeFichasSchema,
  MudarEtapaEntradaSchema,
  NomeDoCampoSchema,
  registrarDadoEntradaDoCampo,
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
  registrarDado: RegistrarDadoCadastral;
  confirmarDado: ConfirmarDadoCadastral;
  mudarEtapa: MudarEtapa;
  atribuirFicha: AtribuirFicha;
}

/** Remove chaves com `undefined` (exactOptionalPropertyTypes). */
const semVazios = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as {
    [K in keyof T]: Exclude<T[K], undefined>;
  };

const ParamsDoCampo = z.object({ id: z.string(), campo: NomeDoCampoSchema });

/** Adaptador de entrada do painel do intermediário. Valida com os contratos e delega aos casos de uso. */
export function rotasDeFichas(app: FastifyInstance, casos: CasosDeUsoDoPainel) {
  app.get('/fichas', async (req) => {
    const filtro = FiltroDeFichasSchema.parse(req.query);
    const fichas = await casos.listarFichas.executar(semVazios(filtro));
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

  // Pelo painel, quem informa é o intermediário: o dado já nasce conferido por ele.
  app.put('/fichas/:id/dados/:campo', async (req) => {
    const { id, campo } = ParamsDoCampo.parse(req.params);
    const { valor } = registrarDadoEntradaDoCampo(campo).parse(req.body);
    const ficha = await casos.registrarDado.executar({
      fichaId: id,
      campo,
      valor: valor as never,
      origem: 'intermediario',
    });
    return paraDetalhe(ficha);
  });

  app.post('/fichas/:id/dados/:campo/confirmacao', async (req) => {
    const { id, campo } = ParamsDoCampo.parse(req.params);
    return paraDetalhe(
      await casos.confirmarDado.executar({ fichaId: id, campo, por: 'intermediario' }),
    );
  });

  app.put('/fichas/:id/etapa', async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const entrada = MudarEtapaEntradaSchema.parse(req.body);
    return paraDetalhe(await casos.mudarEtapa.executar({ fichaId: id, ...semVazios(entrada) }));
  });

  app.put('/fichas/:id/atribuicao', async (req) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const entrada = AtribuirFichaEntradaSchema.parse(req.body);
    return paraDetalhe(await casos.atribuirFicha.executar({ fichaId: id, ...semVazios(entrada) }));
  });
}
