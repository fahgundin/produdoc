import { ErroDeAplicacao } from '@produdoc/aplicacao';
import type { ErroDto } from '@produdoc/contratos';
import { ErroDeDominio } from '@produdoc/dominio';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';

const STATUS_DA_APLICACAO: Record<ErroDeAplicacao['codigo'], number> = {
  FICHA_NAO_ENCONTRADA: 404,
  PREVISAO_DESATUALIZADA: 409,
  AUDIO_INDISPONIVEL: 404,
  DADO_DESATUALIZADO: 409,
  TELEFONE_JA_CADASTRADO: 409,
  CREDENCIAIS_INVALIDAS: 401,
  SESSAO_INVALIDA: 401,
  ACESSO_NEGADO: 403,
  INTERMEDIARIO_INVALIDO: 422,
  ACOES_EXIGEM_INSTITUICAO: 422,
  CPF_NAO_INFORMADO: 422,
  CONSENTIMENTO_AUSENTE: 403,
  BASE_DE_EMBARGOS_INDISPONIVEL: 503,
  BASE_DE_EMBARGOS_DESATUALIZADA: 503,
  CHECAGEM_DE_EMBARGO_DESLIGADA: 403,
  CHECAGEM_SO_FICHA_FICTICIA: 403,
  CONSENTIMENTO_NAO_CONFIRMADO: 422,
  BOAS_VINDAS_NAO_PERMITIDA: 422,
  BOAS_VINDAS_JA_ENVIADAS: 409,
  REQUISITO_NAO_ENCONTRADO: 404,
  MODELO_NAO_ENCONTRADO: 404,
  ORIENTACAO_NAO_ENCONTRADA: 404,
  VERSAO_NAO_ENCONTRADA: 404,
  UNIDADE_NAO_ENCONTRADA: 404,
  INSTITUICAO_NAO_CADASTRADA: 404,
};

/** Erros de domínio que são "não encontrado" (o padrão do domínio é 422). */
const NAO_ENCONTRADO_NO_DOMINIO = new Set([
  'ITEM_NAO_ENCONTRADO',
  'ACAO_NAO_ENCONTRADA',
  'IMPEDIMENTO_NAO_ENCONTRADO',
  'AVALIACAO_AMBIENTAL_NAO_ENCONTRADA',
]);
/** Erros de domínio em que outra ação chegou antes (409). */
const CONFLITO_NO_DOMINIO = new Set([
  'LEAD_INDISPONIVEL',
  'LEAD_JA_ATRIBUIDO',
  'VERSAO_DESATUALIZADA',
]);

export function tratarErro(
  erro: FastifyError | Error,
  _req: FastifyRequest,
  resposta: FastifyReply,
) {
  const enviar = (status: number, corpo: ErroDto) => resposta.status(status).send(corpo);
  if (erro instanceof ErroDeAplicacao) {
    return enviar(STATUS_DA_APLICACAO[erro.codigo], {
      codigo: erro.codigo,
      mensagem: erro.message,
    });
  }
  if (erro instanceof ErroDeDominio) {
    const status = NAO_ENCONTRADO_NO_DOMINIO.has(erro.codigo)
      ? 404
      : CONFLITO_NO_DOMINIO.has(erro.codigo)
        ? 409
        : 422;
    return enviar(status, { codigo: erro.codigo, mensagem: erro.message });
  }
  if (erro instanceof ZodError) {
    return enviar(422, {
      codigo: 'ENTRADA_INVALIDA',
      mensagem: erro.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      campos: erro.issues.map((i) => ({ campo: i.path.join('.'), motivo: i.message })),
    });
  }
  resposta.log.error(erro);
  return enviar(500, { codigo: 'ERRO_INTERNO', mensagem: 'Erro interno' });
}
