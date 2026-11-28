import type { FichaFamilia, TipoDeDocumento } from '@produdoc/dominio';

/**
 * Textos curtos e sem jargão para o agricultor (PROJETO.md, princípio 1).
 * Conteúdo de orientação é curado por humano: alterar estes textos exige revisão no PR.
 */
export const NOME_SIMPLES: Record<TipoDeDocumento, string> = {
  cpf: 'o CPF',
  identidade: 'o RG ou a CNH',
  'comprovante-residencia': 'um comprovante de endereço (conta de luz, por exemplo)',
  caf: 'o CAF (cadastro da agricultura familiar)',
  'comprovante-terra': 'um papel da terra (escritura, contrato ou declaração de posse)',
  car: 'o CAR (cadastro ambiental da propriedade)',
  'consulta-embargo': 'a consulta de embargo, que o técnico faz para você',
};

export function textoDoProximoPasso(ficha: FichaFamilia): string {
  const passo = ficha.proximoPasso();
  const primeiroNome = ficha.nomeResponsavel.split(' ')[0];
  if (!passo) {
    return `${primeiroNome}, seus documentos estão em dia por aqui. O técnico vai falar com você sobre o próximo passo.`;
  }
  if (passo.situacao === 'irregular') {
    return `${primeiroNome}, tem um problema com ${NOME_SIMPLES[passo.tipo]}: ${passo.observacao ?? ''}. Responda "ajuda" que um técnico fala com você.`;
  }
  return `${primeiroNome}, o próximo passo é ${NOME_SIMPLES[passo.tipo]}. Pode mandar uma foto aqui mesmo.`;
}

/**
 * Boas-vindas para a família cadastrada pelo intermediário (não foi ela que puxou a conversa).
 * Texto curado: mudança exige revisão humana no PR (AGENTS.md, seção 1).
 */
export function textoDeBoasVindasDoPainel(ficha: FichaFamilia): string {
  const primeiroNome = ficha.nomeResponsavel.split(' ')[0];
  return (
    `Olá, ${primeiroNome}! Um técnico cadastrou você para ajudar a juntar os documentos do crédito, ` +
    'um passo de cada vez, por aqui. Se não quiser receber mensagens, é só avisar o técnico. ' +
    textoDoProximoPasso(ficha)
  );
}
