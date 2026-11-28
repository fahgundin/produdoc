import {
  Cpf,
  NOMES_DOS_CAMPOS,
  type AtividadeProdutiva,
  type FichaFamilia,
  type NomeDoCampo,
  type TipoDeDocumento,
  type TipoDePosse,
  type ValoresCadastrais,
} from '@produdoc/dominio';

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
export const VERSAO_DO_CONSENTIMENTO = '2026-11-28.5';
export const PEDIDO_DE_CONSENTIMENTO =
  'Olá! Esta é uma mensagem automática da Produdoc. Para ajudar com seus documentos, ' +
  'precisamos guardar seus dados e usar nos nossos servidores. Suas fotos e seu áudio não são ' +
  'enviados a outras empresas para serem lidos ou transcritos. Você aceita? Responda SIM ou NÃO, ' +
  'escrevendo ou por áudio. Se responder por áudio, ele só é usado para entender o seu sim ou não.';

export const ORIENTACAO_SEM_CONSENTIMENTO =
  'Tudo bem, não vamos anotar os dados da sua família. Para o crédito, em geral ' +
  `se pede: ${Object.values(NOME_SIMPLES).slice(0, 6).join('; ')}. Se mudar de ideia, escreva SIM.`;

export const PEDIDO_DE_EXCLUSAO_ANOTADO =
  'Anotamos o seu pedido para apagar os dados. Uma pessoa vai cuidar disso.';

const COM_ARQUIVO = Object.entries(NOME_SIMPLES).filter(([tipo]) => tipo !== 'consulta-embargo');
/** Opções numeradas, na ordem de `NOME_SIMPLES` (a consulta de embargo não é um arquivo da família). */
export const TIPOS_POR_NUMERO = COM_ARQUIVO.map(([tipo]) => tipo as TipoDeDocumento);
export const PERGUNTA_QUAL_DOCUMENTO = `Recebi, mas não reconheci. Isso é o quê? Responda o número: ${COM_ARQUIVO.map(
  ([, nome], i) => `${i + 1}) ${nome}`,
).join('; ')}.`;
export const ARQUIVO_GRANDE_DEMAIS =
  'Esse arquivo é grande demais. Pode mandar uma foto ou PDF de até 10 MB?';
export const FORMATO_NAO_ACEITO = 'Só consigo receber foto ou PDF. Pode mandar de novo?';
export const ARQUIVO_NAO_RECEBIDO = 'Não consegui receber o arquivo. Pode mandar de novo?';

/** O CPF vem como número; foto só é pedida dos documentos (#73). */
const COMO_MANDAR_O_CPF = 'Pode mandar escrito ou falado num áudio, um número de cada vez.';
export const CPF_ANOTADO = 'Anotei o seu CPF. Um técnico vai conferir.';
export const CPF_NAO_CONFERE = `Não consegui confirmar esse CPF. São 11 números. ${COMO_MANDAR_O_CPF}`;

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
  if (passo.tipo === 'cpf') {
    return `Ótimo, o próximo passo é o número do seu CPF. ${COMO_MANDAR_O_CPF}`;
  }
  const convite = passo.tipo === 'consulta-embargo' ? '' : ' Pode mandar uma foto aqui mesmo.';
  return `${primeiroNome}, o próximo passo é ${NOME_SIMPLES[passo.tipo]}.${convite}`;
}

/**
 * Boas-vindas para a família que o intermediário cadastrou no painel (não foi ela que puxou a conversa).
 * O texto é neutro sobre quem atendeu (pode ser técnico, banco, cooperativa ou ONG) e só promete o que
 * existe: pedir para parar de receber é falar com quem atendeu. O próximo passo vem logo em seguida.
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

/*
 * Devolutiva (#13). Fonte: PROJETO.md, princípio 5 (o que foi extraído volta ao agricultor), e
 * implicação "o produtor ouve ou lê o resumo e confirma" (fricção 12) —
 * https://github.com/fahgundin/desafio3-hackathon-impacthub/blob/main/pesquisa/analises/analise-ideia-central-projeto.md
 */
const NOME_DO_CAMPO: Record<NomeDoCampo, string> = {
  comunidade: 'comunidade',
  areaHectares: 'tamanho da terra',
  tipoDePosse: 'terra',
  atividades: 'o que produz',
  rendaAnualEstimada: 'renda por ano',
  membros: 'pessoas na família',
};

const POSSE: Record<TipoDePosse, string> = {
  propria: 'própria',
  arrendada: 'arrendada',
  parceria: 'em parceria',
  comodato: 'emprestada (comodato)',
  posse: 'de posse',
  assentamento: 'em assentamento',
};

const ATIVIDADE: Record<AtividadeProdutiva, string> = {
  'lavoura-temporaria': 'lavoura de safra',
  'lavoura-permanente': 'lavoura permanente',
  horticultura: 'horta',
  fruticultura: 'frutas',
  'pecuaria-de-leite': 'gado de leite',
  'pecuaria-de-corte': 'gado de corte',
  avicultura: 'aves',
  suinocultura: 'porcos',
  piscicultura: 'peixes',
  apicultura: 'abelhas',
  extrativismo: 'extrativismo',
  agroindustria: 'agroindústria',
  outra: 'outra atividade',
};

const VALOR: { [C in NomeDoCampo]: (v: ValoresCadastrais[C]) => string } = {
  comunidade: (v) => v,
  areaHectares: (v) => `${v.toLocaleString('pt-BR')} hectares`,
  tipoDePosse: (v) => POSSE[v],
  atividades: (v) => v.map((a) => ATIVIDADE[a]).join(', '),
  rendaAnualEstimada: (v) => `R$ ${v.toLocaleString('pt-BR')}`,
  // Só a quantidade: nome e documento de cada pessoa não voltam pelo WhatsApp.
  membros: (v) => String(v.length),
};

function item<C extends NomeDoCampo>(ficha: FichaFamilia, nome: C): string | undefined {
  const campo = ficha.dados.campo(nome);
  if (!campo || ficha.dados.emAberto(nome)) return undefined;
  return `${NOME_DO_CAMPO[nome]}: ${VALOR[nome](campo.valor)}`;
}

/** Resumo curto do que foi entendido, com uma pergunta só. */
export function textoDaDevolutiva(ficha: FichaFamilia, campos: readonly NomeDoCampo[]): string {
  const itens = campos.flatMap((c) => item(ficha, c) ?? []);
  return Cpf.mascararEmTexto(
    `Entendi assim: ${itens.join('; ')}. Está certo? Responda SIM ou NÃO.`,
  );
}

export const DADOS_CONFIRMADOS = 'Obrigado! O técnico ainda vai conferir.';
export const PEDIDO_DE_CORRECAO =
  'Tudo bem. Pode me dizer de novo como é o certo, escrevendo ou por áudio.';

/** Resposta a "minha ficha": o que se sabe, sem CPF completo, e o próximo passo. */
export function textoDaMinhaFicha(ficha: FichaFamilia): string {
  const itens = NOMES_DOS_CAMPOS.flatMap((nome) => {
    const texto = item(ficha, nome);
    if (!texto) return [];
    const conferido = ficha.dados.campo(nome)?.confirmacao === 'confirmado-pelo-intermediario';
    return conferido ? texto : `${texto} (falta conferir)`;
  });
  if (ficha.cpf) itens.unshift(`CPF: ${ficha.cpf.mascarado()}`);
  const resumo = itens.length
    ? `Na sua ficha: ${itens.join('; ')}.`
    : 'Sua ficha ainda não tem dados anotados.';
  return `${Cpf.mascararEmTexto(resumo)} ${textoDoProximoPasso(ficha)}`;
}
