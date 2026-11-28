import { OpenAPIRegistry, OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import {
  AtualizarDocumentoEntradaSchema,
  CriarFichaEntradaSchema,
  ErroSchema,
  FichaDetalheSchema,
  FiltroDeFichasSchema,
  ListaDeFichasSchema,
  TipoDeDocumentoSchema,
} from './fichas';
import { ChecagemDeEmbargoSchema } from './checagens';
import { AtribuirFichaEntradaSchema, MudarEtapaEntradaSchema } from './acompanhamento';
import { NomeDoCampoSchema, RegistrarDadoEntradaSchema } from './dados-cadastrais';
import { AcessosDaFichaSchema, EntrarEntradaSchema, SessaoSchema, UsuarioSchema } from './sessao';
import { WebhookWhatsAppSchema } from './whatsapp';
import { z } from './zod';

/** Versão do contrato. Mudança incompatível = major + ADR (docs/contratos/README.md). */
export const VERSAO_DO_CONTRATO = '1.1.0';

const erro = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErroSchema } },
});

export type DocumentoOpenApi = ReturnType<OpenApiGeneratorV31['generateDocument']>;

export function gerarDocumentoOpenApi(): DocumentoOpenApi {
  const registro = new OpenAPIRegistry();
  registro.registerComponent('securitySchemes', 'sessao', { type: 'http', scheme: 'bearer' });

  /** Rotas do painel exigem sessão e podem responder 401. */
  const r = {
    registerPath: (rota: Parameters<OpenAPIRegistry['registerPath']>[0]) =>
      registro.registerPath(
        rota.tags?.includes('Painel')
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
    path: '/fichas/{id}/documentos/{tipo}',
    tags: ['Painel'],
    summary: 'Atualiza a situação de um documento; avisa o agricultor se o próximo passo mudar',
    request: {
      params: IdDaFicha.extend({ tipo: TipoDeDocumentoSchema }),
      body: { content: { 'application/json': { schema: AtualizarDocumentoEntradaSchema } } },
    },
    responses: {
      200: {
        description: 'Ficha atualizada',
        content: { 'application/json': { schema: FichaDetalheSchema } },
      },
      404: erro('Não encontrada'),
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
      404: erro('Não encontrada'),
      422: erro('Entrada inválida'),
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
      422: erro('CPF_NAO_INFORMADO: a ficha não tem CPF'),
      503: erro('BASE_DE_EMBARGOS_INDISPONIVEL: a base do Ibama ainda não foi carregada'),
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

  r.registerPath({
    method: 'get',
    path: '/webhooks/whatsapp',
    tags: ['WhatsApp'],
    summary: 'Verificação do webhook pela Meta (hub.challenge)',
    request: {
      query: z.object({
        'hub.mode': z.literal('subscribe'),
        'hub.verify_token': z.string(),
        'hub.challenge': z.string(),
      }),
    },
    responses: {
      200: { description: 'Devolve hub.challenge em texto' },
      403: { description: 'Token inválido' },
    },
  });

  r.registerPath({
    method: 'post',
    path: '/webhooks/whatsapp',
    tags: ['WhatsApp'],
    summary: 'Mensagens recebidas do agricultor',
    request: { body: { content: { 'application/json': { schema: WebhookWhatsAppSchema } } } },
    responses: { 200: { description: 'Recebido (sempre 200 para a Meta não reenviar)' } },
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
