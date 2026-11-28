/**
 * Saneamento de texto livre (mensagens de erro, detalhes de diagnóstico, logs) antes de mostrar ou gravar.
 * Dados pessoais e de conexão não podem vazar por aqui (AGENTS.md, seção 6.4).
 */

/** Tira do texto sequências longas de dígitos (telefone, CPF). */
export const semDadosPessoais = (texto: string) => texto.replace(/\d[\d.\-\s]{6,}\d/g, '***');

/**
 * Além dos dados pessoais, tira o que identifica a conexão: URLs (`postgres://usuario:senha@host/banco`),
 * IPs, nomes de host, usuário e banco citados por mensagens de driver.
 */
export function semDadosDeConexao(texto: string): string {
  return semDadosPessoais(
    texto
      .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '[url]')
      .replace(/\b(user|role|database|usuário|banco)\s+"[^"]*"/gi, '$1 "***"')
      .replace(/\b(ENOTFOUND|EAI_AGAIN)\s+\S+/g, '$1 [host]')
      .replace(/\bhost\s+"?[^\s",]+"?/gi, 'host [host]')
      .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?/g, '[ip]')
      .replace(/\[?\b(?:[0-9a-f]{1,4}:){2,7}[0-9a-f]{0,4}\b\]?(?::\d+)?/gi, '[ip]')
      .replace(/\b[a-z0-9_-]+(?:\.[a-z0-9_-]+)+(?::\d+)?\b/gi, '[host]'),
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
