import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import {
  AtualizarDocumentoEntradaSchema,
  BoasVindasEnviadasSchema,
  CriarFichaEntradaSchema,
  EnviarBoasVindasEntradaSchema,
  ErroSchema,
  FichaAposAtualizarDocumentoSchema,
  FichaDetalheSchema,
  FiltroDeFichasSchema,
  ListaDeFichasSchema,
} from './fichas';
import {
  AlterarAcaoEntradaSchema,
  AndamentoDasAcoesSchema,
  CriarAcaoEntradaSchema,
  MudarEstadoDaAcaoEntradaSchema,
} from './acoes';
import {
  AlterarImpedimentoEntradaSchema,
  MudarEstadoDoImpedimentoEntradaSchema,
  RegistrarImpedimentoEntradaSchema,
  ResumoDeImpedimentosSchema,
} from './impedimentos';
import {
  AvaliacaoAmbientalSchema,
  AvaliacoesAmbientaisSchema,
  RegistrarAvaliacaoAmbientalEntradaSchema,
  RegistrarVerificacaoAmbientalEntradaSchema,
  ResumoDasAvaliacoesAmbientaisSchema,
} from './avaliacoes-ambientais';
import { ChecagemDeEmbargoSchema } from './checagens';
import {
  CriarOrientacaoEntradaSchema,
  FiltroDeOrientacoesSchema,
  ListaDeOrientacoesSchema,
  OrientacaoDaPendenciaSchema,
  OrientacaoDeRegularizacaoSchema,
  PublicarOrientacaoEntradaSchema,
  RedigirOrientacaoEntradaSchema,
  RetirarOrientacaoEntradaSchema,
  VersaoHistoricaDaOrientacaoSchema,
} from './orientacoes';
import {
  BuscaExternaDeUnidadesEntradaSchema,
  DadosDaUnidadeEntradaSchema,
  FiltroDeUnidadesSchema,
  IndicacaoDeUnidadesSchema,
  ListaDeUnidadesSchema,
  ResultadoDaBuscaExternaSchema,
  RetirarUnidadeEntradaSchema,
  UnidadeDeAtendimentoSchema,
} from './unidades-de-atendimento';
import {
  AcrescentarItemEntradaSchema,
  AlterarItemEntradaSchema,
  AlterarSituacaoEntradaSchema,
  CriarModeloEntradaSchema,
  CriarRequisitoEntradaSchema,
  DispensarItemEntradaSchema,
  FiltroDeModelosSchema,
  FiltroDeRequisitosSchema,
  ListaDeModelosSchema,
  ListaDeRequisitosSchema,
  PreverAplicabilidadeEntradaSchema,
  PrevisaoDeAplicabilidadeSchema,
  ModeloDeChecklistSchema,
  MontarChecklistEntradaSchema,
  RequisitoSchema,
  RevisarModeloEntradaSchema,
  RevisarRequisitoEntradaSchema,
} from './checklist';
import { AtribuirFichaEntradaSchema, MudarEtapaEntradaSchema } from './acompanhamento';
import { EnviarMensagemEntradaSchema } from './linha-do-tempo';
import { NomeDoCampoSchema, RegistrarDadoEntradaSchema } from './dados-cadastrais';
import { AcessosDaFichaSchema, EntrarEntradaSchema, SessaoSchema, UsuarioSchema } from './sessao';
import {
  CenarioSchema,
  ConversaSchema,
  EstadoDoDebugSchema,
  ExecucaoSchema,
  FamiliaDoDebugSchema,
  MensagemSimuladaEntradaSchema,
  ResultadoDoDebugSchema,
  SimulacoesEntradaSchema,
} from './debug';
import {
  AtribuirLeadEntradaSchema,
  DescartarLeadEntradaSchema,
  ListaDeColegasSchema,
  ListaDeLeadsSchema,
} from './leads';
import {
  InstituicaoEntradaSchema,
  ListaDeInstituicoesSchema,
  MinhaInstituicaoSchema,
  ReencaminharLeadEntradaSchema,
} from './instituicoes';
import { WebhookWhatsAppSchema } from './whatsapp';
import { ExportarFichaConsultaSchema, TIPO_DE_CONTEUDO_DA_EXPORTACAO } from './exportacao';
import { z } from './zod';

/** Versão do contrato. Mudança incompatível = major + ADR (docs/contratos/README.md). */
export const VERSAO_DO_CONTRATO = '3.16.0';

const erro = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErroSchema } },
});

export type DocumentoOpenApi = ReturnType<OpenApiGeneratorV31['generateDocument']>;

export function gerarDocumentoOpenApi(): DocumentoOpenApi {
  const registro = new OpenAPIRegistry();
  registro.registerComponent('securitySchemes', 'sessao', { type: 'http', scheme: 'bearer' });
  registro.registerComponent('securitySchemes', 'debug', {
    type: 'apiKey',
    in: 'header',
    name: 'x-debug-token',
    description:
      'Só desenvolvimento. As rotas /debug/* NÃO existem na API principal: ficam num segundo listener, só em 127.0.0.1, na porta DEBUG_PORTA (padrão 3334). Sem DEBUG_TOKEN configurado, o acesso é apenas pela máquina local. Com ou sem token, POST e PUT exigem o cabeçalho x-produdoc-debug: 1 (ou Origin do app de debug). Login de intermediário não vale aqui.',
  });

  /** Rotas do painel exigem sessão e podem responder 401. */
  const r = {
    registerPath: (rota: Parameters<OpenAPIRegistry['registerPath']>[0]) =>
      registro.registerPath(
        rota.tags?.includes('Debug')
          ? {
              ...rota,
              security: [{ debug: [] }],
              // As rotas /debug/* NÃO estão na API principal: só no listener de debug.
              servers: [
                {
                  url: 'http://127.0.0.1:3334',
                  description: 'Listener de debug (DEBUG_PORTA), só desenvolvimento, só loopback',
                },
              ],
              // POST e PUT mudam estado: o cabeçalho próprio é a defesa contra CSRF.
              ...(rota.method === 'post' || rota.method === 'put'
                ? {
                    request: {
                      ...rota.request,
                      headers: z.object({
                        // Opcional no contrato: um `Origin` do app de debug também libera a mudança.
                        'x-produdoc-debug': z.literal('1').optional().openapi({
                          description:
                            'Obrigatório, a menos que a requisição traga o Origin do app de debug. Sem um dos dois: 403 DEBUG_RESTRITO.',
                        }),
                      }),
                    },
                  }
                : {}),
              responses: {
                403: erro(
                  'DEBUG_RESTRITO: fora da máquina local, Host não local, requisição repassada por proxy, sem x-debug-token (quando há DEBUG_TOKEN) ou POST/PUT sem x-produdoc-debug',
                ),
                ...rota.responses,
              },
            }
          : rota.tags?.includes('Painel')
            ? {
                ...rota,
                security: [{ sessao: [] }],
                responses: {
                  ...rota.responses,
                  401: erro('SESSAO_INVALIDA: sem sessão ou sessão vencida'),
                },
              }
            : rota,
      ),
  };
  const IdDaFicha = z.object({ id: z.string() });

  r.registerPath({
    method: 'get',
    path: '/fichas',
    tags: ['Painel'],
    summary: 'Fila de fichas do intermediário (irregulares primeiro)',
    request: { query: FiltroDeFichasSchema },
    responses: {
      200: {
        description: 'Lista',
        content: { 'application/json': { schema: ListaDeFichasSchema } },
      },
    },
  });

  r.registerPath({
    method: 'post',
    path: '/fichas',
    tags: ['Painel'],
    summary: 'Intermediário cria uma ficha sem passar pelo WhatsApp',
    request: { body: { content: { 'application/json': { schema: CriarFichaEntradaSchema } } } },
    responses: {
      201: {
        description: 'Criada',
        content: { 'application/json': { schema: FichaDetalheSchema } },
      },
      409: erro('Telefone já cadastrado'),
      422: erro('Dados inválidos'),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/fichas/{id}/boas-vindas',
    tags: ['Painel'],
    summary:
      'Convida a família para o WhatsApp: só com consentimento, só ficha criada pelo painel na instituição de quem pede, e uma vez por ficha',
    request: {
      params: IdDaFicha,
      body: { content: { 'application/json': { schema: EnviarBoasVindasEntradaSchema } } },
    },
    responses: {
      200: {
        description: 'Mensagem enviada ao telefone cadastrado',
        content: { 'application/json': { schema: BoasVindasEnviadasSchema } },
      },
      404: erro('Não encontrada'),
      409: erro('BOAS_VINDAS_JA_ENVIADAS: já enviadas para esta ficha (nada é reenviado)'),
      422: erro(
        'CONSENTIMENTO_NAO_CONFIRMADO, BOAS_VINDAS_NAO_PERMITIDA (só ficha do painel da própria instituição) ou corpo inválido',
      ),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/fichas/{id}',
    tags: ['Painel'],
    summary: 'Ficha completa da família',
    request: { params: IdDaFicha },
    responses: {
      200: {
        description: 'Ficha',
        content: { 'application/json': { schema: FichaDetalheSchema } },
      },
      404: erro('Não encontrada'),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/fichas/{id}/documentos/{itemId}',
    tags: ['Painel'],
    summary:
      'Atualiza a situação de um item do checklist da ficha; avisa o agricultor se o próximo passo mudar',
    request: {
      params: IdDaFicha.extend({ itemId: z.string() }),
      body: { content: { 'application/json': { schema: AtualizarDocumentoEntradaSchema } } },
    },
    responses: {
      200: {
        description: 'Ficha atualizada',
        content: { 'application/json': { schema: FichaAposAtualizarDocumentoSchema } },
      },
      404: erro('Ficha ou item não encontrado'),
      422: erro('Dados inválidos'),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/fichas/{id}/dados/{campo}',
    tags: ['Painel'],
    summary: 'Intermediário informa ou corrige um dado cadastral (já nasce conferido por ele)',
    request: {
      params: IdDaFicha.extend({ campo: NomeDoCampoSchema }),
      body: { content: { 'application/json': { schema: RegistrarDadoEntradaSchema } } },
    },
    responses: {
      200: {
        description: 'Ficha atualizada',
        content: { 'application/json': { schema: FichaDetalheSchema } },
      },
      404: erro('Não encontrada'),
      409: erro('DADO_DESATUALIZADO'),
      422: erro('Valor inválido para o campo'),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/fichas/{id}/dados/{campo}/confirmacao',
    tags: ['Painel'],
    summary: 'Intermediário confere um dado que veio do agricultor (áudio, texto ou foto)',
    request: { params: IdDaFicha.extend({ campo: NomeDoCampoSchema }) },
    responses: {
      200: {
        description: 'Ficha atualizada',
        content: { 'application/json': { schema: FichaDetalheSchema } },
      },
      404: erro('Não encontrada'),
      422: erro('Campo vazio'),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/fichas/{id}/dados/{campo}/perguntar-novamente',
    tags: ['Painel'],
    summary: 'Marca um campo para perguntar novamente ao agricultor',
    request: { params: IdDaFicha.extend({ campo: NomeDoCampoSchema }) },
    responses: {
      200: {
        description: 'Ficha atualizada',
        content: { 'application/json': { schema: FichaDetalheSchema } },
      },
      404: erro('Não encontrada'),
      422: erro('Campo vazio'),
    },
  });
  r.registerPath({
    method: 'get',
    path: '/fichas/{id}/dados/{campo}/audio',
    tags: ['Painel'],
    summary: 'Reproduz o áudio associado ao campo com consentimento',
    request: { params: IdDaFicha.extend({ campo: NomeDoCampoSchema }) },
    responses: {
      200: {
        description: 'Áudio original',
        content: { 'audio/ogg': { schema: z.string().openapi({ format: 'binary' }) } },
      },
      404: erro('Ficha ou áudio indisponível'),
    },
  });
  r.registerPath({
    method: 'get',
    path: '/fichas/{id}/exportacao',
    tags: ['Painel'],
    summary:
      'Baixa a ficha em PDF ou CSV: dados cadastrais só com valor depois de conferidos pelo intermediário',
    request: { params: IdDaFicha, query: ExportarFichaConsultaSchema },
    responses: {
      200: {
        description: 'Arquivo (Content-Disposition: attachment; sem cache)',
        content: {
          [TIPO_DE_CONTEUDO_DA_EXPORTACAO.pdf]: {
            schema: z.string().openapi({ format: 'binary' }),
          },
          [TIPO_DE_CONTEUDO_DA_EXPORTACAO.csv]: { schema: z.string() },
        },
      },
      404: erro('Não encontrada'),
      422: erro('ENTRADA_INVALIDA: formato ausente ou desconhecido'),
    },
  });
  r.registerPath({
    method: 'put',
    path: '/fichas/{id}/etapa',
    tags: ['Painel'],
    summary: 'Move a ficha no acompanhamento do cadastro',
    request: {
      params: IdDaFicha,
      body: { content: { 'application/json': { schema: MudarEtapaEntradaSchema } } },
    },
    responses: {
      200: {
        description: 'Ficha atualizada',
        content: { 'application/json': { schema: FichaDetalheSchema } },
      },
      403: erro('ACESSO_NEGADO: lead que está com outra pessoa da instituição'),
      404: erro('Não encontrada'),
      422: erro('TRANSICAO_INVALIDA, MOTIVO_OBRIGATORIO, PENDENCIAS_ABERTAS ou entrada inválida'),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/fichas/{id}/atribuicao',
    tags: ['Painel'],
    summary: 'Atribui a ficha a uma instituição e, opcionalmente, a um intermediário',
    request: {
      params: IdDaFicha,
      body: { content: { 'application/json': { schema: AtribuirFichaEntradaSchema } } },
    },
    responses: {
      200: {
        description: 'Ficha atualizada',
        content: { 'application/json': { schema: FichaDetalheSchema } },
      },
      403: erro('ACESSO_NEGADO: destino não permitido ou lead que está com outra pessoa'),
      404: erro('Não encontrada'),
      422: erro('Entrada inválida'),
    },
  });

  // ---- Caixa de leads (#17) ----
  const fichaDoLead = {
    200: {
      description: 'Ficha atualizada',
      content: { 'application/json': { schema: FichaDetalheSchema } },
    },
    403: erro('ACESSO_NEGADO: o lead está com outra pessoa da instituição'),
    404: erro('Não encontrada'),
    409: erro('LEAD_INDISPONIVEL: a ficha já saiu da caixa de leads'),
  };
  r.registerPath({
    method: 'get',
    path: '/leads',
    tags: ['Painel'],
    summary: 'Caixa de leads: fichas que passaram da validação e esperam o intermediário',
    responses: {
      200: {
        description: 'Leads visíveis a quem está logado',
        content: { 'application/json': { schema: ListaDeLeadsSchema } },
      },
    },
  });
  r.registerPath({
    method: 'post',
    path: '/leads/{id}/assumir',
    tags: ['Painel'],
    summary: 'Assume o lead: atribui a quem está logado e passa a ficha para conferência',
    request: { params: IdDaFicha },
    responses: fichaDoLead,
  });
  r.registerPath({
    method: 'post',
    path: '/leads/{id}/descartar',
    tags: ['Painel'],
    summary: 'Descarta o lead (encerra a ficha) com motivo',
    request: {
      params: IdDaFicha,
      body: { content: { 'application/json': { schema: DescartarLeadEntradaSchema } } },
    },
    responses: { ...fichaDoLead, 422: erro('MOTIVO_OBRIGATORIO ou entrada inválida') },
  });
  r.registerPath({
    method: 'post',
    path: '/leads/{id}/atribuicao',
    tags: ['Painel'],
    summary: 'Define quem vai atender o lead; ele continua na caixa até ser assumido',
    request: {
      params: IdDaFicha,
      body: { content: { 'application/json': { schema: AtribuirLeadEntradaSchema } } },
    },
    responses: { ...fichaDoLead, 422: erro('INTERMEDIARIO_INVALIDO ou entrada inválida') },
  });
  r.registerPath({
    method: 'post',
    path: '/leads/{id}/reencaminhar',
    tags: ['Painel'],
    summary:
      'Passa o lead que chegou para a sua instituição a outra instituição cadastrada (#27); a família é avisada',
    request: {
      params: IdDaFicha,
      body: { content: { 'application/json': { schema: ReencaminharLeadEntradaSchema } } },
    },
    responses: {
      ...fichaDoLead,
      200: {
        description:
          'Ficha atualizada, como a outra instituição a vê agora. Quem reencaminhou deixa de vê-la.',
        content: { 'application/json': { schema: FichaAposAtualizarDocumentoSchema } },
      },
      403: erro(
        'ACESSO_NEGADO: o lead está com outra pessoa ou não chegou para a sua instituição (lead da fila geral se assume)',
      ),
      404: erro('FICHA_NAO_ENCONTRADA ou INSTITUICAO_NAO_CADASTRADA (destino)'),
      422: erro('MESMA_INSTITUICAO ou entrada inválida'),
    },
  });

  // ---- Instituições que recebem leads (#27) ----
  r.registerPath({
    method: 'get',
    path: '/instituicoes',
    tags: ['Painel'],
    summary: 'Instituições cadastradas para receber leads (para reencaminhar)',
    responses: {
      200: {
        description: 'Nome, tipo e municípios de atuação, por id',
        content: { 'application/json': { schema: ListaDeInstituicoesSchema } },
      },
    },
  });
  r.registerPath({
    method: 'get',
    path: '/instituicoes/minha',
    tags: ['Painel'],
    summary: 'Cadastro da instituição de quem está logado, com o código do QR de convite',
    responses: {
      200: {
        description: 'Cadastro da instituição',
        content: { 'application/json': { schema: MinhaInstituicaoSchema } },
      },
      404: erro('INSTITUICAO_NAO_CADASTRADA'),
    },
  });
  r.registerPath({
    method: 'put',
    path: '/instituicoes/minha',
    tags: ['Painel'],
    summary:
      'Cadastra ou altera a instituição de quem está logado (só o administrador); o código de convite nasce no primeiro cadastro',
    request: {
      body: { content: { 'application/json': { schema: InstituicaoEntradaSchema } } },
    },
    responses: {
      200: {
        description: 'Cadastro salvo',
        content: { 'application/json': { schema: MinhaInstituicaoSchema } },
      },
      403: erro('ACESSO_NEGADO: só o administrador da instituição'),
      422: erro(
        'MUNICIPIO_INVALIDO, APELIDO_INVALIDO, INTERMEDIARIO_INVALIDO (login de fora da instituição) ou entrada inválida',
      ),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/colegas',
    tags: ['Painel'],
    summary: 'Pessoas ativas da instituição de quem está logado',
    responses: {
      200: {
        description: 'Id e nome, em ordem de nome',
        content: { 'application/json': { schema: ListaDeColegasSchema } },
      },
    },
  });

  // ---- Catálogo de requisitos e modelos de checklist (global; só o administrador escreve) ----
  const IdDoRequisito = z.object({ id: z.string() });
  const respostaDoRequisito = (description: string) => ({
    description,
    content: { 'application/json': { schema: RequisitoSchema } },
  });
  const respostaDoModelo = (description: string) => ({
    description,
    content: { 'application/json': { schema: ModeloDeChecklistSchema } },
  });
  const corpo = (schema: z.ZodType) => ({ content: { 'application/json': { schema } } });

  r.registerPath({
    method: 'get',
    path: '/requisitos',
    tags: ['Painel'],
    summary: 'Catálogo de requisitos (documentos e normas exigidos)',
    request: { query: FiltroDeRequisitosSchema },
    responses: {
      200: {
        description: 'Lista',
        content: { 'application/json': { schema: ListaDeRequisitosSchema } },
      },
    },
  });

  r.registerPath({
    method: 'post',
    path: '/requisitos',
    tags: ['Painel'],
    summary: 'Cadastra um requisito (só administrador). Sem link de referência é recusado',
    request: { body: corpo(CriarRequisitoEntradaSchema) },
    responses: {
      201: respostaDoRequisito('Criado'),
      403: erro('ACESSO_NEGADO'),
      422: erro(
        'LINK_DE_REFERENCIA_OBRIGATORIO, LINK_DE_REFERENCIA_INVALIDO ou outra entrada inválida',
      ),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/requisitos/{id}',
    tags: ['Painel'],
    summary: 'Um requisito do catálogo',
    request: { params: IdDoRequisito },
    responses: { 200: respostaDoRequisito('Requisito'), 404: erro('REQUISITO_NAO_ENCONTRADO') },
  });

  r.registerPath({
    method: 'put',
    path: '/requisitos/{id}',
    tags: ['Painel'],
    summary: 'Revisa um requisito (só administrador); registra a data e quem revisou',
    request: { params: IdDoRequisito, body: corpo(RevisarRequisitoEntradaSchema) },
    responses: {
      200: respostaDoRequisito('Requisito revisado'),
      403: erro('ACESSO_NEGADO'),
      404: erro('REQUISITO_NAO_ENCONTRADO'),
      422: erro('Entrada inválida'),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/requisitos/{id}/situacao',
    tags: ['Painel'],
    summary:
      'Ativa ou inativa um requisito (só administrador). Inativo não entra em checklist novo',
    request: { params: IdDoRequisito, body: corpo(AlterarSituacaoEntradaSchema) },
    responses: {
      200: respostaDoRequisito('Requisito'),
      403: erro('ACESSO_NEGADO'),
      404: erro('REQUISITO_NAO_ENCONTRADO'),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/modelos-de-checklist',
    tags: ['Painel'],
    summary: 'Modelos de checklist (ex.: Pronaf custeio — MT)',
    request: { query: FiltroDeModelosSchema },
    responses: {
      200: {
        description: 'Lista',
        content: { 'application/json': { schema: ListaDeModelosSchema } },
      },
    },
  });

  r.registerPath({
    method: 'post',
    path: '/modelos-de-checklist',
    tags: ['Painel'],
    summary: 'Cadastra um modelo que agrupa requisitos do catálogo (só administrador)',
    request: { body: corpo(CriarModeloEntradaSchema) },
    responses: {
      201: respostaDoModelo('Criado'),
      403: erro('ACESSO_NEGADO'),
      404: erro('REQUISITO_NAO_ENCONTRADO: algum requisito não está no catálogo'),
      422: erro('Entrada inválida'),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/modelos-de-checklist/{id}',
    tags: ['Painel'],
    summary: 'Um modelo de checklist',
    request: { params: IdDoRequisito },
    responses: { 200: respostaDoModelo('Modelo'), 404: erro('MODELO_NAO_ENCONTRADO') },
  });

  r.registerPath({
    method: 'put',
    path: '/modelos-de-checklist/{id}',
    tags: ['Painel'],
    summary: 'Revisa um modelo (só administrador); fichas já montadas não mudam',
    request: { params: IdDoRequisito, body: corpo(RevisarModeloEntradaSchema) },
    responses: {
      200: respostaDoModelo('Modelo revisado'),
      403: erro('ACESSO_NEGADO'),
      404: erro('MODELO_NAO_ENCONTRADO ou REQUISITO_NAO_ENCONTRADO'),
      422: erro('Entrada inválida'),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/modelos-de-checklist/{id}/situacao',
    tags: ['Painel'],
    summary: 'Ativa ou inativa um modelo (só administrador)',
    request: { params: IdDoRequisito, body: corpo(AlterarSituacaoEntradaSchema) },
    responses: {
      200: respostaDoModelo('Modelo'),
      403: erro('ACESSO_NEGADO'),
      404: erro('MODELO_NAO_ENCONTRADO'),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/requisitos/previsao-de-aplicabilidade',
    tags: ['Painel'],
    summary: 'Mostra quais fichas visíveis mudam de enquadramento com as regras propostas',
    request: { body: corpo(PreverAplicabilidadeEntradaSchema) },
    responses: {
      200: {
        description: 'Previsão, sem alterar as fichas',
        content: { 'application/json': { schema: PrevisaoDeAplicabilidadeSchema } },
      },
      422: erro('Regra inválida'),
    },
  });

  // ---- Checklist próprio de cada ficha ----
  const respostaDaFicha = {
    description: 'Ficha atualizada',
    content: { 'application/json': { schema: FichaDetalheSchema } },
  };
  const IdDoItem = IdDaFicha.extend({ itemId: z.string() });

  r.registerPath({
    method: 'post',
    path: '/fichas/{id}/checklist/montagem',
    tags: ['Painel'],
    summary:
      'Monta ou completa o checklist da ficha a partir do modelo e das regras (nunca remove nem reabre itens)',
    request: { params: IdDaFicha, body: corpo(MontarChecklistEntradaSchema) },
    responses: {
      200: respostaDaFicha,
      404: erro('FICHA_NAO_ENCONTRADA ou MODELO_NAO_ENCONTRADO'),
      409: erro('PREVISAO_DESATUALIZADA'),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/fichas/{id}/checklist/itens',
    tags: ['Painel'],
    summary: 'Acrescenta um requisito do catálogo ou uma exigência avulsa ao checklist da ficha',
    request: { params: IdDaFicha, body: corpo(AcrescentarItemEntradaSchema) },
    responses: {
      201: respostaDaFicha,
      404: erro('FICHA_NAO_ENCONTRADA ou REQUISITO_NAO_ENCONTRADO'),
      422: erro('REQUISITO_INATIVO, ITEM_JA_NO_CHECKLIST ou entrada inválida'),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/fichas/{id}/checklist/itens/{itemId}',
    tags: ['Painel'],
    summary: 'Altera um item só nesta ficha (texto, camada, link, validade); fica no histórico',
    request: { params: IdDoItem, body: corpo(AlterarItemEntradaSchema) },
    responses: {
      200: respostaDaFicha,
      404: erro('Ficha ou item não encontrado'),
      422: erro('ITEM_DISPENSADO ou entrada inválida'),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/fichas/{id}/checklist/itens/{itemId}/dispensa',
    tags: ['Painel'],
    summary: 'Dispensa o item nesta ficha, com motivo obrigatório; fica no histórico',
    request: { params: IdDoItem, body: corpo(DispensarItemEntradaSchema) },
    responses: {
      200: respostaDaFicha,
      404: erro('Ficha ou item não encontrado'),
      422: erro('MOTIVO_OBRIGATORIO ou ITEM_JA_DISPENSADO'),
    },
  });

  r.registerPath({
    method: 'delete',
    path: '/fichas/{id}/checklist/itens/{itemId}/dispensa',
    tags: ['Painel'],
    summary: 'Reativa um item dispensado',
    request: { params: IdDoItem },
    responses: {
      200: respostaDaFicha,
      404: erro('Ficha ou item não encontrado'),
      422: erro('ITEM_NAO_DISPENSADO'),
    },
  });

  // ---- Ações de regularização das pendências (#57) ----
  const IdDaAcao = IdDaFicha.extend({ acaoId: z.string() });
  const recusasDeEscrita = {
    403: erro(
      'ACESSO_NEGADO: lead com outra pessoa, ou responsável colega definido sem ser administrador',
    ),
  };

  r.registerPath({
    method: 'post',
    path: '/fichas/{id}/acoes',
    tags: ['Painel'],
    summary:
      'Abre uma ação de regularização para uma pendência (só em ficha da instituição de quem está logado)',
    request: { params: IdDaFicha, body: corpo(CriarAcaoEntradaSchema) },
    responses: {
      201: respostaDaFicha,
      ...recusasDeEscrita,
      404: erro('FICHA_NAO_ENCONTRADA ou ITEM_NAO_ENCONTRADO'),
      422: erro(
        'ACOES_EXIGEM_INSTITUICAO, ITEM_SEM_PENDENCIA, ITEM_DISPENSADO, INTERMEDIARIO_INVALIDO, DESCRICAO_OBRIGATORIA, PROXIMO_PASSO_OBRIGATORIO ou entrada inválida',
      ),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/fichas/{id}/acoes/{acaoId}',
    tags: ['Painel'],
    summary: 'Altera uma ação aberta; o que mudou fica na linha do tempo. Não muda o documento',
    request: { params: IdDaAcao, body: corpo(AlterarAcaoEntradaSchema) },
    responses: {
      200: respostaDaFicha,
      ...recusasDeEscrita,
      404: erro('FICHA_NAO_ENCONTRADA ou ACAO_NAO_ENCONTRADA'),
      422: erro(
        'ACOES_EXIGEM_INSTITUICAO, ACAO_CONCLUIDA, DEPENDENCIA_INCOMPATIVEL, INTERMEDIARIO_INVALIDO, DESCRICAO_OBRIGATORIA, PROXIMO_PASSO_OBRIGATORIO ou entrada inválida',
      ),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/fichas/{id}/acoes/{acaoId}/estado',
    tags: ['Painel'],
    summary:
      'Muda o estado, conclui (com justificativa) ou reabre a ação. Concluir não confere o documento nem declara regularidade',
    request: { params: IdDaAcao, body: corpo(MudarEstadoDaAcaoEntradaSchema) },
    responses: {
      200: respostaDaFicha,
      403: erro('ACESSO_NEGADO: lead que está com outra pessoa da instituição'),
      404: erro('FICHA_NAO_ENCONTRADA ou ACAO_NAO_ENCONTRADA'),
      422: erro(
        'ACOES_EXIGEM_INSTITUICAO, TRANSICAO_INVALIDA, JUSTIFICATIVA_OBRIGATORIA ou entrada inválida',
      ),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/fichas/{id}/acoes/andamento',
    tags: ['Painel'],
    summary: 'Andamento resumido das ações da ficha, sem texto livre',
    request: { params: IdDaFicha },
    responses: {
      200: {
        description: 'Resumo',
        content: { 'application/json': { schema: AndamentoDasAcoesSchema } },
      },
      404: erro('Não encontrada'),
    },
  });

  // ---- Impedimentos além da documentação (#76) ----
  const IdDoImpedimento = IdDaFicha.extend({ impedimentoId: z.string() });

  r.registerPath({
    method: 'post',
    path: '/fichas/{id}/impedimentos',
    tags: ['Painel'],
    summary:
      'Registra um impedimento além da documentação (só em ficha da instituição de quem está logado). É um registro do que foi informado, não uma decisão de crédito',
    request: { params: IdDaFicha, body: corpo(RegistrarImpedimentoEntradaSchema) },
    responses: {
      201: respostaDaFicha,
      ...recusasDeEscrita,
      404: erro('FICHA_NAO_ENCONTRADA'),
      422: erro(
        'ACOES_EXIGEM_INSTITUICAO, ORIGEM_INCOMPATIVEL, JUSTIFICATIVA_OBRIGATORIA, PROXIMO_PASSO_OBRIGATORIO, INTERMEDIARIO_INVALIDO ou entrada inválida',
      ),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/fichas/{id}/impedimentos/{impedimentoId}',
    tags: ['Painel'],
    summary:
      'Muda o responsável ou o próximo passo de um impedimento aberto; a justificativa registrada nunca muda',
    request: { params: IdDoImpedimento, body: corpo(AlterarImpedimentoEntradaSchema) },
    responses: {
      200: respostaDaFicha,
      ...recusasDeEscrita,
      404: erro('FICHA_NAO_ENCONTRADA ou IMPEDIMENTO_NAO_ENCONTRADO'),
      422: erro(
        'ACOES_EXIGEM_INSTITUICAO, IMPEDIMENTO_FECHADO, INTERMEDIARIO_INVALIDO, PROXIMO_PASSO_OBRIGATORIO ou entrada inválida',
      ),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/fichas/{id}/impedimentos/{impedimentoId}/estado',
    tags: ['Painel'],
    summary:
      'Muda o estado, resolve, descarta ou reabre o impedimento, com a origem da informação. O histórico anterior é mantido e os documentos não mudam',
    request: { params: IdDoImpedimento, body: corpo(MudarEstadoDoImpedimentoEntradaSchema) },
    responses: {
      200: respostaDaFicha,
      403: erro('ACESSO_NEGADO: lead que está com outra pessoa da instituição'),
      404: erro('FICHA_NAO_ENCONTRADA ou IMPEDIMENTO_NAO_ENCONTRADO'),
      422: erro(
        'ACOES_EXIGEM_INSTITUICAO, TRANSICAO_INVALIDA, ORIGEM_INCOMPATIVEL, JUSTIFICATIVA_OBRIGATORIA ou entrada inválida',
      ),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/fichas/{id}/impedimentos/resumo',
    tags: ['Painel'],
    summary:
      'Resumo dos impedimentos ao lado da prontidão documental, sem texto livre (uso futuro pelo bot)',
    request: { params: IdDaFicha },
    responses: {
      200: {
        description: 'Resumo',
        content: { 'application/json': { schema: ResumoDeImpedimentosSchema } },
      },
      404: erro('Não encontrada'),
    },
  });

  // ---- Orientações de regularização por requisito (#54; global, só o administrador escreve) ----
  const IdDaOrientacao = z.object({ id: z.string() });
  const respostaDaOrientacao = (description: string) => ({
    description,
    content: { 'application/json': { schema: OrientacaoDeRegularizacaoSchema } },
  });
  const ERROS_DO_CONTEUDO =
    'FONTE_OBRIGATORIA, FONTE_INVALIDA, PASSOS_OBRIGATORIOS, SERVICO_OBRIGATORIO, CANAL_OBRIGATORIO, ' +
    'UF_INVALIDA, REGRA_INVALIDA ou outra entrada inválida';

  r.registerPath({
    method: 'get',
    path: '/orientacoes',
    tags: ['Painel'],
    summary: 'Orientações de regularização do catálogo, com todas as versões',
    request: { query: FiltroDeOrientacoesSchema },
    responses: {
      200: {
        description: 'Lista por id',
        content: { 'application/json': { schema: ListaDeOrientacoesSchema } },
      },
    },
  });

  r.registerPath({
    method: 'post',
    path: '/orientacoes',
    tags: ['Painel'],
    summary:
      'Cria a orientação de um requisito como rascunho na versão 1 (só administrador). Sem fonte é recusada',
    request: { body: corpo(CriarOrientacaoEntradaSchema) },
    responses: {
      201: respostaDaOrientacao('Criada'),
      403: erro('ACESSO_NEGADO'),
      404: erro('REQUISITO_NAO_ENCONTRADO'),
      422: erro(ERROS_DO_CONTEUDO),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/orientacoes/{id}',
    tags: ['Painel'],
    summary: 'Uma orientação, com todas as versões',
    request: { params: IdDaOrientacao },
    responses: {
      200: respostaDaOrientacao('Orientação'),
      404: erro('ORIENTACAO_NAO_ENCONTRADA'),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/orientacoes/{id}/rascunho',
    tags: ['Painel'],
    summary:
      'Escreve o rascunho (só administrador): substitui o aberto ou abre a próxima versão; a publicada não muda',
    request: { params: IdDaOrientacao, body: corpo(RedigirOrientacaoEntradaSchema) },
    responses: {
      200: respostaDaOrientacao('Orientação'),
      403: erro('ACESSO_NEGADO'),
      404: erro('ORIENTACAO_NAO_ENCONTRADA'),
      422: erro(ERROS_DO_CONTEUDO),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/orientacoes/{id}/publicacao',
    tags: ['Painel'],
    summary:
      'Publica o rascunho revisado (só administrador); quem publica fica como revisor. A versão publicada antes é retirada',
    request: { params: IdDaOrientacao, body: corpo(PublicarOrientacaoEntradaSchema) },
    responses: {
      200: respostaDaOrientacao('Orientação'),
      403: erro('ACESSO_NEGADO'),
      404: erro('ORIENTACAO_NAO_ENCONTRADA'),
      409: erro('VERSAO_DESATUALIZADA: o rascunho aberto é outra versão'),
      422: erro('SEM_RASCUNHO'),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/orientacoes/{id}/retirada',
    tags: ['Painel'],
    summary: 'Tira a versão publicada do atendimento (só administrador); ela fica no histórico',
    request: { params: IdDaOrientacao, body: corpo(RetirarOrientacaoEntradaSchema) },
    responses: {
      200: respostaDaOrientacao('Orientação'),
      403: erro('ACESSO_NEGADO'),
      404: erro('ORIENTACAO_NAO_ENCONTRADA'),
      422: erro('SEM_VERSAO_PUBLICADA ou MOTIVO_OBRIGATORIO'),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/orientacoes/{id}/versoes/{versao}',
    tags: ['Painel'],
    summary: 'Uma versão do histórico: identifica o conteúdo entregue com orientacaoId + versao',
    request: {
      params: IdDaOrientacao.extend({ versao: z.coerce.number().int().positive() }),
    },
    responses: {
      200: {
        description: 'Versão',
        content: { 'application/json': { schema: VersaoHistoricaDaOrientacaoSchema } },
      },
      404: erro('ORIENTACAO_NAO_ENCONTRADA ou VERSAO_NAO_ENCONTRADA'),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/fichas/{id}/checklist/itens/{itemId}/orientacao',
    tags: ['Painel'],
    summary:
      'Como resolver a pendência: orientação publicada que vale para o perfil e a região da ficha, ou encaminhamento humano',
    request: { params: IdDaFicha.extend({ itemId: z.string() }) },
    responses: {
      200: {
        description: 'Orientação publicada (com a versão) ou sem orientação confiável',
        content: { 'application/json': { schema: OrientacaoDaPendenciaSchema } },
      },
      404: erro('FICHA_NAO_ENCONTRADA ou ITEM_NAO_ENCONTRADO'),
    },
  });

  // ---- Unidades de atendimento (#55; global, só o administrador escreve) ----
  const IdDaUnidade = z.object({ id: z.string() });
  const respostaDaUnidade = (description: string) => ({
    description,
    content: { 'application/json': { schema: UnidadeDeAtendimentoSchema } },
  });
  const ERROS_DA_UNIDADE =
    'FONTE_OBRIGATORIA, FONTE_INVALIDA, SERVICO_OBRIGATORIO, SERVICO_REPETIDO, MUNICIPIOS_OBRIGATORIOS, ' +
    'MUNICIPIO_INVALIDO, ENDERECO_OBRIGATORIO, CONTATO_INVALIDO, COORDENADAS_INVALIDAS ou outra entrada inválida';

  r.registerPath({
    method: 'get',
    path: '/unidades-de-atendimento',
    tags: ['Painel'],
    summary: 'Unidades de atendimento do catálogo (a verificar, publicadas e retiradas)',
    request: { query: FiltroDeUnidadesSchema },
    responses: {
      200: {
        description: 'Lista por id',
        content: { 'application/json': { schema: ListaDeUnidadesSchema } },
      },
    },
  });

  r.registerPath({
    method: 'post',
    path: '/unidades-de-atendimento',
    tags: ['Painel'],
    summary:
      'Cadastra uma unidade a verificar (só administrador); só é indicada depois de publicada',
    request: { body: corpo(DadosDaUnidadeEntradaSchema) },
    responses: {
      201: respostaDaUnidade('Cadastrada'),
      403: erro('ACESSO_NEGADO'),
      404: erro('REQUISITO_NAO_ENCONTRADO'),
      422: erro(ERROS_DA_UNIDADE),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/unidades-de-atendimento/busca-externa',
    tags: ['Painel'],
    summary:
      'Procura unidades em fonte externa (só administrador); o que vier fica a verificar, com origem e data',
    request: { body: corpo(BuscaExternaDeUnidadesEntradaSchema) },
    responses: {
      200: {
        description: 'Resultado da busca; falha da fonte não muda o catálogo',
        content: { 'application/json': { schema: ResultadoDaBuscaExternaSchema } },
      },
      403: erro('ACESSO_NEGADO'),
      404: erro('REQUISITO_NAO_ENCONTRADO'),
      422: erro('MUNICIPIO_INVALIDO'),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/unidades-de-atendimento/{id}',
    tags: ['Painel'],
    summary: 'Uma unidade de atendimento',
    request: { params: IdDaUnidade },
    responses: {
      200: respostaDaUnidade('Unidade'),
      404: erro('UNIDADE_NAO_ENCONTRADA'),
    },
  });

  r.registerPath({
    method: 'put',
    path: '/unidades-de-atendimento/{id}',
    tags: ['Painel'],
    summary: 'Troca os dados (só administrador); a unidade volta a verificar até nova publicação',
    request: { params: IdDaUnidade, body: corpo(DadosDaUnidadeEntradaSchema) },
    responses: {
      200: respostaDaUnidade('Unidade'),
      403: erro('ACESSO_NEGADO'),
      404: erro('UNIDADE_NAO_ENCONTRADA ou REQUISITO_NAO_ENCONTRADO'),
      422: erro(`${ERROS_DA_UNIDADE} ou UNIDADE_RETIRADA`),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/unidades-de-atendimento/{id}/publicacao',
    tags: ['Painel'],
    summary:
      'Publica a unidade a verificar (só administrador); quem publica fica como quem conferiu na fonte',
    request: { params: IdDaUnidade },
    responses: {
      200: respostaDaUnidade('Unidade'),
      403: erro('ACESSO_NEGADO'),
      404: erro('UNIDADE_NAO_ENCONTRADA'),
      422: erro('UNIDADE_NAO_ESTA_A_VERIFICAR'),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/unidades-de-atendimento/{id}/retirada',
    tags: ['Painel'],
    summary: 'Tira a unidade das indicações (só administrador); o registro fica',
    request: { params: IdDaUnidade, body: corpo(RetirarUnidadeEntradaSchema) },
    responses: {
      200: respostaDaUnidade('Unidade'),
      403: erro('ACESSO_NEGADO'),
      404: erro('UNIDADE_NAO_ENCONTRADA'),
      422: erro('MOTIVO_OBRIGATORIO ou UNIDADE_RETIRADA'),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/fichas/{id}/checklist/itens/{itemId}/unidades-de-atendimento',
    tags: ['Painel'],
    summary:
      'Onde resolver a pendência: poucas unidades publicadas para o município confirmado da ficha, com proximidade quando calculável',
    request: { params: IdDaFicha.extend({ itemId: z.string() }) },
    responses: {
      200: {
        description: 'Unidades, pedido de município ou encaminhamento humano',
        content: { 'application/json': { schema: IndicacaoDeUnidadesSchema } },
      },
      404: erro('FICHA_NAO_ENCONTRADA ou ITEM_NAO_ENCONTRADO'),
    },
  });

  // ---- Avaliações ambientais por imóvel (#85) ----
  const IdDaAvaliacao = IdDaFicha.extend({ avaliacaoId: z.string() });
  const respostaDaAvaliacao = (description: string) => ({
    description,
    content: { 'application/json': { schema: AvaliacaoAmbientalSchema } },
  });

  r.registerPath({
    method: 'post',
    path: '/fichas/{id}/avaliacoes-ambientais',
    tags: ['Painel'],
    summary:
      'Começa a avaliação ambiental de um imóvel da ficha (só em ficha da instituição de quem está logado). Separada da conferência documental: não muda documento nem etapa',
    request: { params: IdDaFicha, body: corpo(RegistrarAvaliacaoAmbientalEntradaSchema) },
    responses: {
      201: respostaDaAvaliacao('Avaliação criada, ainda sem verificações'),
      403: erro('ACESSO_NEGADO: lead que está com outra pessoa da instituição'),
      404: erro('FICHA_NAO_ENCONTRADA'),
      422: erro(
        'ACOES_EXIGEM_INSTITUICAO, IMOVEL_OBRIGATORIO, IMOVEL_JA_AVALIADO ou entrada inválida',
      ),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/fichas/{id}/avaliacoes-ambientais/{avaliacaoId}/verificacoes',
    tags: ['Painel'],
    summary:
      'Registra uma nova versão de verificação (escopo, fonte, data, alcance, resultado e evidências). As versões anteriores são preservadas; nenhum documento é conferido',
    request: { params: IdDaAvaliacao, body: corpo(RegistrarVerificacaoAmbientalEntradaSchema) },
    responses: {
      201: respostaDaAvaliacao('Avaliação com a nova versão no fim de `registros`'),
      403: erro('ACESSO_NEGADO: lead que está com outra pessoa da instituição'),
      404: erro('FICHA_NAO_ENCONTRADA ou AVALIACAO_AMBIENTAL_NAO_ENCONTRADA'),
      422: erro(
        'ACOES_EXIGEM_INSTITUICAO, FONTE_NAO_PERMITE_CONCLUIR, RELATO_NAO_CONCLUI, EVIDENCIA_OBRIGATORIA, DATA_DA_CONSULTA_INVALIDA, MOTIVO_OBRIGATORIO, LIMITACAO_OBRIGATORIA, PROXIMA_PROVIDENCIA_OBRIGATORIA, EVIDENCIA_DESCONHECIDA, EVIDENCIA_COM_LINK, ACAO_DESCONHECIDA ou entrada inválida',
      ),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/fichas/{id}/avaliacoes-ambientais',
    tags: ['Painel'],
    summary:
      'Avaliações ambientais da ficha com todas as versões e evidências (histórico completo)',
    request: { params: IdDaFicha },
    responses: {
      200: {
        description: 'Avaliações, na ordem em que foram criadas',
        content: { 'application/json': { schema: AvaliacoesAmbientaisSchema } },
      },
      404: erro('Não encontrada'),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/fichas/{id}/avaliacoes-ambientais/resumo',
    tags: ['Painel'],
    summary:
      'Resumo por imóvel e por verificação, para o painel e (no futuro) o bot. Sem selo de regularidade ambiental',
    request: { params: IdDaFicha },
    responses: {
      200: {
        description: 'Resumo',
        content: { 'application/json': { schema: ResumoDasAvaliacoesAmbientaisSchema } },
      },
      404: erro('Não encontrada'),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/fichas/{id}/checagens/embargo',
    tags: ['Painel'],
    summary:
      'Intermediário checa o embargo do Ibama pelo CPF da ficha (base aberta, carga periódica) e o resultado vira o documento consulta-embargo',
    request: { params: IdDaFicha },
    responses: {
      200: {
        description: 'Checagem feita (conferido ou irregular) e gravada na ficha',
        content: { 'application/json': { schema: ChecagemDeEmbargoSchema } },
      },
      404: erro('Não encontrada'),
      403: erro(
        'CHECAGEM_DE_EMBARGO_DESLIGADA (desligada por padrão até o consentimento, #9) ou CHECAGEM_SO_FICHA_FICTICIA (ligada só para demonstração)',
      ),
      422: erro('CPF_NAO_INFORMADO: a ficha não tem CPF'),
      503: erro(
        'BASE_DE_EMBARGOS_INDISPONIVEL (não carregada, corrompida, ilegível ou com data inválida ou futura) ou BASE_DE_EMBARGOS_DESATUALIZADA (mais velha que EMBARGOS_IDADE_MAXIMA_DIAS)',
      ),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/fichas/{id}/mensagens',
    tags: ['Painel'],
    summary:
      'Intermediário responde ao agricultor pelo mesmo número do WhatsApp; entra na linha do tempo',
    request: {
      params: IdDaFicha,
      body: { content: { 'application/json': { schema: EnviarMensagemEntradaSchema } } },
    },
    responses: {
      201: {
        description: 'Mensagem enviada; ficha com a linha do tempo atualizada',
        content: { 'application/json': { schema: FichaDetalheSchema } },
      },
      404: erro('Não encontrada'),
      422: erro('MENSAGEM_VAZIA, MENSAGEM_LONGA_DEMAIS ou entrada inválida'),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/fichas/{id}/bot/retomar',
    tags: ['Painel'],
    summary: 'Intermediário devolve a conversa ao bot, que volta a responder à família',
    request: { params: IdDaFicha },
    responses: {
      200: {
        description: 'Ficha com o bot retomado',
        content: { 'application/json': { schema: FichaDetalheSchema } },
      },
      404: erro('Não encontrada'),
    },
  });

  r.registerPath({
    method: 'post',
    path: '/sessoes',
    tags: ['Sessão'],
    summary: 'Login do intermediário',
    request: { body: { content: { 'application/json': { schema: EntrarEntradaSchema } } } },
    responses: {
      201: {
        description: 'Sessão criada',
        content: { 'application/json': { schema: SessaoSchema } },
      },
      401: erro(
        'CREDENCIAIS_INVALIDAS (mesma resposta para e-mail inexistente, senha errada ou usuário inativo)',
      ),
    },
  });

  r.registerPath({
    method: 'get',
    path: '/sessoes/atual',
    tags: ['Painel'],
    summary: 'Usuário da sessão atual',
    responses: {
      200: { description: 'Usuário', content: { 'application/json': { schema: UsuarioSchema } } },
    },
  });

  r.registerPath({
    method: 'get',
    path: '/fichas/{id}/acessos',
    tags: ['Painel'],
    summary: 'Trilha de quem acessou a ficha (só administrador da instituição)',
    request: { params: IdDaFicha },
    responses: {
      200: {
        description: 'Acessos',
        content: { 'application/json': { schema: AcessosDaFichaSchema } },
      },
      403: erro('ACESSO_NEGADO'),
      404: erro('Não encontrada'),
    },
  });

  const json = <T>(schema: T, description = 'OK') => ({
    description,
    content: { 'application/json': { schema } },
  });
  const debug = 'Debug';
  const erroDoDebug = erro(
    'DEBUG_RESTRITO (fora da máquina local, Host não local, requisição repassada por proxy, sem x-debug-token quando há DEBUG_TOKEN, ou POST/PUT sem x-produdoc-debug) ou DEBUG_SO_FICTICIO (telefone fora das famílias fictícias)',
  );
  r.registerPath({
    method: 'get',
    path: '/debug/estado',
    tags: [debug],
    summary: 'Adaptadores ativos e simulações',
    responses: { 200: json(EstadoDoDebugSchema) },
  });
  r.registerPath({
    method: 'post',
    path: '/debug/adaptadores/verificacao',
    tags: [debug],
    summary: 'Verifica agora a conexão de cada adaptador',
    responses: { 200: json(EstadoDoDebugSchema) },
  });
  r.registerPath({
    method: 'put',
    path: '/debug/simulacoes',
    tags: [debug],
    summary: 'Liga/desliga falha de envio e indisponibilidade da transcrição',
    request: { body: { content: { 'application/json': { schema: SimulacoesEntradaSchema } } } },
    responses: { 200: json(EstadoDoDebugSchema) },
  });
  r.registerPath({
    method: 'get',
    path: '/debug/familias',
    tags: [debug],
    summary: 'Famílias fictícias disponíveis',
    responses: { 200: json(z.object({ itens: z.array(FamiliaDoDebugSchema) })) },
  });
  r.registerPath({
    method: 'post',
    path: '/debug/mensagens',
    tags: [debug],
    summary: 'Simula uma mensagem do agricultor pelo MESMO processamento do webhook',
    request: {
      body: { content: { 'application/json': { schema: MensagemSimuladaEntradaSchema } } },
    },
    responses: { 200: json(ResultadoDoDebugSchema), 403: erroDoDebug },
  });
  r.registerPath({
    method: 'get',
    path: '/debug/conversas/{telefone}',
    tags: [debug],
    summary: 'Conversa simulada e ficha vinculada',
    request: { params: z.object({ telefone: z.string() }) },
    responses: { 200: json(ConversaSchema), 403: erroDoDebug },
  });
  r.registerPath({
    method: 'get',
    path: '/debug/execucoes',
    tags: [debug],
    summary: 'Últimas execuções rastreadas',
    responses: { 200: json(z.object({ itens: z.array(ExecucaoSchema) })) },
  });
  r.registerPath({
    method: 'post',
    path: '/debug/cenarios/{cenario}',
    tags: [debug],
    summary: 'Roda um cenário reproduzível de ponta a ponta',
    request: { params: z.object({ cenario: CenarioSchema }) },
    responses: { 200: json(ResultadoDoDebugSchema) },
  });

  r.registerPath({
    method: 'post',
    path: '/webhooks/whatsapp',
    tags: ['WhatsApp'],
    summary: 'Eventos da Evolution API (mensagens recebidas do agricultor)',
    request: {
      headers: z.object({ 'x-webhook-secret': z.string() }),
      body: { content: { 'application/json': { schema: WebhookWhatsAppSchema } } },
    },
    responses: {
      200: { description: 'Recebido; o atendimento acontece depois da resposta' },
      401: { description: 'Segredo ausente ou errado' },
      500: {
        description:
          'Não foi possível gravar a mensagem na caixa de entrada; a Evolution reenvia (ADR 0013)',
      },
    },
  });

  return new OpenApiGeneratorV31(registro.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'Produdoc API',
      version: VERSAO_DO_CONTRATO,
      description:
        'API da ficha da família agricultora. Gerado de packages/contratos — não edite à mão.',
    },
  });
}
