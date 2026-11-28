/**
 * Saneamento de texto livre (mensagens de erro, detalhes de diagnóstico, logs) antes de mostrar ou gravar.
 * Dados pessoais e de conexão não podem vazar por aqui (AGENTS.md, seção 6.4).
 */

/** Tira do texto sequências longas de dígitos (telefone, CPF). */
export const semDadosPessoais = (texto: string) =>
  // Datas ISO (2026-11-28) não são dado pessoal: o primeiro ramo as preserva.
  texto.replace(
    /((?<!\d)\d{4}-\d{2}-\d{2}(?!\d))|\d[\d.\-\s]{6,}\d/g,
    (_m, data?: string) => data ?? '***',
  );

const IPV6 =
  /(?<![\w:])\[?(?:(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}|(?:[0-9a-f]{1,4}:){1,7}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6})?|::(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6})?)\]?(?::\d+)?(?![\w:])/gi;
/** Só nomes com sufixo de rede conhecido: `public.fichas` e `rastreamento.ts` não são host. */
const HOST =
  /\b(?:[a-z0-9_-]+\.)+(?:com|net|org|gov|edu|io|dev|app|cloud|br|local|lan|internal|interno|example|test|invalid|localhost)(?!\.\w)(?::\d+)?\b/gi;

/**
 * Além dos dados pessoais, tira o que identifica a conexão: URLs (`postgres://usuario:senha@host/banco`),
 * IPs, nomes de host, usuário e banco citados por mensagens de driver.
 */
export function semDadosDeConexao(texto: string): string {
  return semDadosPessoais(
    texto
      .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '[url]')
      .replace(/\b(user|role|database|usuário|banco)\s+"[^"]*"/gi, '$1 "***"')
      // chave=valor do libpq/ADO (valor pode vir entre aspas); inclui PGPASSWORD= e sslpassword=.
      .replace(
        /\b(\w*password|senha|user|username|usuario|dbname|database|host|hostaddr)\s*=\s*(?:'[^']*'|"[^"]*"|\S+)/gi,
        '$1=***',
      )
      .replace(/\b(ENOTFOUND|EAI_AGAIN)\s+\S+/g, '$1 [host]')
      .replace(/\bhost\s+"?[^\s",]+"?/gi, 'host [host]')
      .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?/g, '[ip]')
      .replace(IPV6, '[ip]')
      .replace(HOST, '[host]'),
  );
}

/** Resumo seguro de um erro para log: nome, código e mensagem sem dados pessoais (nunca `detail` do pg). */
export function resumoDoErro(erro: unknown): { nome: string; codigo?: string; mensagem: string } {
  if (!(erro instanceof Error)) return { nome: 'Erro', mensagem: semDadosPessoais(String(erro)) };
  const codigo = (erro as { code?: unknown }).code;
  return {
    nome: erro.name,
    ...(typeof codigo === 'string' ? { codigo } : {}),
    mensagem: semDadosPessoais(erro.message),
  };
}
