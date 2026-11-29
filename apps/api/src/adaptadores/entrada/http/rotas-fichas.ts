import type {
  AtribuirFicha,
  AtualizarDocumento,
  ChecarEmbargoDaFicha,
  ConfirmarDadoCadastral,
  ConsultarFicha,
  CriarFicha,
  EnviarBoasVindas,
  ListarAcessosDaFicha,
  ListarFichas,
  MudarEtapa,
  RegistrarDadoCadastral,
  RevisarDadoCadastral,
  ResponderAoAgricultor,
  DevolverAoBot,
  ExportarFicha,
} from '@produdoc/aplicacao';
import {
  AtribuirFichaEntradaSchema,
  AtualizarDocumentoEntradaSchema,
  type FichaAposAtualizarDocumentoDto,
  CriarFichaEntradaSchema,
  EnviarBoasVindasEntradaSchema,
  EnviarMensagemEntradaSchema,
  ExportarFichaConsultaSchema,
  FiltroDeFichasSchema,
  MudarEtapaEntradaSchema,
  NomeDoCampoSchema,
  registrarDadoEntradaDoCampo,
  TIPO_DE_CONTEUDO_DA_EXPORTACAO,
  type AcessosDaFichaDto,
  type ChecagemDeEmbargoDto,
  type BoasVindasEnviadasDto,
  type ListaDeFichasDto,
} from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { paraDetalhe, paraResumo } from './mapeadores';
import { semVazios } from './sem-vazios';
import { atorDe } from './sessao';

export interface CasosDeUsoDoPainel {
  criarFicha: CriarFicha;
  enviarBoasVindas: EnviarBoasVindas;
  consultarFicha: ConsultarFicha;
  listarFichas: ListarFichas;
  atualizarDocumento: AtualizarDocumento;
  registrarDado: RegistrarDadoCadastral;
  revisarDado: RevisarDadoCadastral;
  confirmarDado: ConfirmarDadoCadastral;
  mudarEtapa: MudarEtapa;
  atribuirFicha: AtribuirFicha;
  responderAoAgricultor: ResponderAoAgricultor;
  devolverAoBot: DevolverAoBot;
  listarAcessos: ListarAcessosDaFicha;
  checarEmbargo: ChecarEmbargoDaFicha;
  exportarFicha: ExportarFicha;
}

const ParamsDoCampo = z.object({ id: z.string(), campo: NomeDoCampoSchema });

const ParamsDaFicha = z.object({ id: z.string() });

/**
 * Adaptador de entrada do painel do intermediário. Valida com os contratos e delega aos casos de uso.
 * Registrar SEMPRE dentro do escopo protegido por `exigirSessao` (ver composicao.ts).
 */
export function rotasDeFichas(app: FastifyInstance, casos: CasosDeUsoDoPainel) {
  app.get('/fichas', async (req) => {
    const filtro = FiltroDeFichasSchema.parse(req.query);
    const fichas = await casos.listarFichas.executar(atorDe(req), semVazios(filtro));
    return { itens: fichas.map(paraResumo) } satisfies ListaDeFichasDto;
  });

  app.post('/fichas', async (req, resposta) => {
    const { cpf, ...resto } = CriarFichaEntradaSchema.parse(req.body);
    const ficha = await casos.criarFicha.executar({
      ator: atorDe(req),
      ...resto,
      ...(cpf ? { cpf } : {}),
    });
    return resposta.status(201).send(paraDetalhe(ficha));
  });

  app.post('/fichas/:id/boas-vindas', async (req) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const { consentimentoConfirmado } = EnviarBoasVindasEntradaSchema.parse(req.body);
    const { enviadaEm } = await casos.enviarBoasVindas.executar({
      ator: atorDe(req),
      fichaId: id,
      consentimentoConfirmado,
    });
    return { enviadaEm: enviadaEm.toISOString() } satisfies BoasVindasEnviadasDto;
  });

  app.get('/fichas/:id', async (req) => {
    const { id } = ParamsDaFicha.parse(req.params);
    return paraDetalhe(await casos.consultarFicha.executar(atorDe(req), id));
  });

  app.get('/fichas/:id/exportacao', async (req, resposta) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const { formato } = ExportarFichaConsultaSchema.parse(req.query);
    const arquivo = await casos.exportarFicha.executar(atorDe(req), id, formato);
    return resposta
      .header('cache-control', 'private, no-store')
      .header('content-disposition', `attachment; filename="${arquivo.nomeDoArquivo}"`)
      .type(TIPO_DE_CONTEUDO_DA_EXPORTACAO[formato])
      .send(Buffer.from(arquivo.conteudo));
  });

  app.put('/fichas/:id/documentos/:itemId', async (req) => {
    const { id, itemId } = z.object({ id: z.string(), itemId: z.string() }).parse(req.params);
    const { situacao, observacao } = AtualizarDocumentoEntradaSchema.parse(req.body);
    const { ficha, avisoNaoEnviado } = await casos.atualizarDocumento.executar({
      ator: atorDe(req),
      fichaId: id,
      itemId,
      situacao,
      ...(observacao ? { observacao } : {}),
    });
    // Só o fato: o log não leva telefone nem conteúdo (AGENTS.md, seção 6).
    if (avisoNaoEnviado) req.log.warn('aviso ao agricultor não saiu');
    return { ...paraDetalhe(ficha), avisoNaoEnviado } satisfies FichaAposAtualizarDocumentoDto;
  });

  // Pelo painel, quem informa é o intermediário: o dado já nasce conferido por ele.
  app.put('/fichas/:id/dados/:campo', async (req) => {
    const { id, campo } = ParamsDoCampo.parse(req.params);
    const { valor, versaoDosMembros } = registrarDadoEntradaDoCampo(campo).parse(req.body);
    const ficha = await casos.registrarDado.executar({
      ator: atorDe(req),
      fichaId: id,
      campo,
      valor: valor as never,
      ...(versaoDosMembros ? { versaoDosMembros } : {}),
    });
    return paraDetalhe(ficha);
  });

  app.post('/fichas/:id/dados/:campo/confirmacao', async (req) => {
    const { id, campo } = ParamsDoCampo.parse(req.params);
    return paraDetalhe(
      await casos.confirmarDado.executar({ ator: atorDe(req), fichaId: id, campo }),
    );
  });

  app.post('/fichas/:id/dados/:campo/perguntar-novamente', async (req) => {
    const { id, campo } = ParamsDoCampo.parse(req.params);
    return paraDetalhe(await casos.revisarDado.marcar({ ator: atorDe(req), fichaId: id, campo }));
  });

  app.get('/fichas/:id/dados/:campo/audio', async (req, resposta) => {
    const { id, campo } = ParamsDoCampo.parse(req.params);
    const audio = await casos.revisarDado.ouvir({ ator: atorDe(req), fichaId: id, campo });
    return resposta
      .header('cache-control', 'private, no-store')
      .type('audio/ogg')
      .send(Buffer.from(audio));
  });

  app.put('/fichas/:id/etapa', async (req) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const entrada = MudarEtapaEntradaSchema.parse(req.body);
    return paraDetalhe(
      await casos.mudarEtapa.executar({ ator: atorDe(req), fichaId: id, ...semVazios(entrada) }),
    );
  });

  app.put('/fichas/:id/atribuicao', async (req) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const entrada = AtribuirFichaEntradaSchema.parse(req.body ?? {});
    return paraDetalhe(
      await casos.atribuirFicha.executar({ ator: atorDe(req), fichaId: id, ...semVazios(entrada) }),
    );
  });

  // Resposta pelo painel: sai pelo mesmo número do WhatsApp e entra na linha do tempo.
  app.post('/fichas/:id/mensagens', async (req, resposta) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const { texto } = EnviarMensagemEntradaSchema.parse(req.body);
    const ficha = await casos.responderAoAgricultor.executar({
      ator: atorDe(req),
      fichaId: id,
      texto,
    });
    return resposta.status(201).send(paraDetalhe(ficha));
  });

  // O técnico encerra o atendimento: o bot volta a responder (#124).
  app.post('/fichas/:id/bot/retomar', async (req) => {
    const { id } = ParamsDaFicha.parse(req.params);
    return paraDetalhe(await casos.devolverAoBot.executar(atorDe(req), id));
  });

  app.get('/fichas/:id/acessos', async (req) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const acessos = await casos.listarAcessos.executar(atorDe(req), id);
    return {
      itens: acessos.map((a) => ({ usuarioId: a.usuarioId, acao: a.acao, em: a.em.toISOString() })),
    } satisfies AcessosDaFichaDto;
  });

  // Checagem sob demanda do intermediário (a automática depende do consentimento, #9).
  app.post('/fichas/:id/checagens/embargo', async (req) => {
    const { id } = ParamsDaFicha.parse(req.params);
    const r = await casos.checarEmbargo.executar({ ator: atorDe(req), fichaId: id });
    return {
      situacao: r.situacao,
      dataDaBase: r.dataDaBase,
      termos: r.termos,
      ficha: paraDetalhe(r.ficha),
    } satisfies ChecagemDeEmbargoDto;
  });
}
