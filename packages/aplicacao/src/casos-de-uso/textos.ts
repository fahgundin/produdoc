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

/** Mudou o texto do consentimento? Mude também a versão. */
export const VERSAO_DO_CONSENTIMENTO = '2026-11-28.4';
export const PEDIDO_DE_CONSENTIMENTO =
  'Olá! Esta é uma mensagem automática da Produdoc. Para ajudar com seus documentos, ' +
  'precisamos guardar seus dados e usar nos nossos servidores. Seu áudio não é enviado a outras ' +
  'empresas para ser transcrito. Você aceita? Responda SIM ou NÃO, escrevendo ou por áudio. Se responder por áudio, ' +
  'ele só é usado para entender o seu sim ou não.';

export const ORIENTACAO_SEM_CONSENTIMENTO =
  'Tudo bem, não vamos anotar os dados da sua família. Para o crédito, em geral ' +
  `se pede: ${Object.values(NOME_SIMPLES).slice(0, 6).join('; ')}. Se mudar de ideia, escreva SIM.`;

export const PEDIDO_DE_EXCLUSAO_ANOTADO =
  'Anotamos o seu pedido para apagar os dados. Uma pessoa vai cuidar disso.';

export const PEDIDO_PARA_REPETIR =
  'Não consegui entender o seu áudio. Pode mandar outro, falando com clareza, ' +
  'num lugar com menos barulho? Se preferir, mande uma mensagem de texto.';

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
 * Boas-vindas para a família que o intermediário cadastrou no painel (não foi ela que puxou a conversa).
 * O texto é neutro sobre quem atendeu (pode ser técnico, banco, cooperativa ou ONG) e só promete o que
 * existe: pedir para parar de receber é falar com quem atendeu. O próximo passo já começa com o nome.
 *
 * Fonte: implicação 1, "o consultor é a porta de entrada, e o WhatsApp vem depois" —
 * https://github.com/fahgundin/desafio3-hackathon-impacthub/blob/main/pesquisa/analises/analise-ideia-central-projeto.md
 * Texto curado: mudança exige revisão humana no PR (AGENTS.md, seção 1).
 */
export function textoDeBoasVindasDoPainel(ficha: FichaFamilia): string {
  return (
    'Olá! Quem atendeu você pessoalmente cadastrou este número para ajudar a juntar os documentos ' +
    'do crédito, um passo de cada vez, por aqui. ' +
    'Se não quiser receber mensagens, é só avisar quem atendeu você. ' +
    textoDoProximoPasso(ficha)
  );
}
