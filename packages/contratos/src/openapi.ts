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
import { AtribuirFichaEntradaSchema, MudarEtapaEntradaSchema } from './acompanhamento';
import { NomeDoCampoSchema, RegistrarDadoEntradaSchema } from './dados-cadastrais';
import { WebhookWhatsAppSchema } from './whatsapp';
import { z } from './zod';

/** Versão do contrato. Mudança incompatível = major + ADR (docs/contratos/README.md). */
export const VERSAO_DO_CONTRATO = '0.3.0';

const erro = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErroSchema } },
});

export type DocumentoOpenApi = ReturnType<OpenApiGeneratorV31['generateDocument']>;

export function gerarDocumentoOpenApi(): DocumentoOpenApi {
  const r = new OpenAPIRegistry();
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

  return new OpenApiGeneratorV31(r.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'Produdoc API',
      version: VERSAO_DO_CONTRATO,
      description:
        'API da ficha da família agricultora. Gerado de packages/contratos — não edite à mão.',
    },
  });
}
