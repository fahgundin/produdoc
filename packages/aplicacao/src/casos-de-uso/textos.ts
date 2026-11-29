import {
  Cpf,
  NOMES_DOS_CAMPOS,
  type AtividadeProdutiva,
  type CampoDaColeta,
  type FichaFamilia,
  type NomeDoCampo,
  type TipoDeDocumento,
  type TipoDePosse,
  type ValoresCadastrais,
} from '@produdoc/dominio';

/**
 * Textos curtos e sem jargão para o agricultor (PROJETO.md, princípio 1).
 * Conteúdo de orientação é curado por humano: alterar estes textos exige revisão no PR.
 * A apresentação dos itens da ficha usa o `nomeSimples` cadastrado.
 * Fonte: https://github.com/fahgundin/desafio3-hackathon-impacthub/blob/main/pesquisa/analises/analise-ideia-central-projeto.md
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

/** Prazo que o consentimento promete ao agricultor (#102); a retenção não pode passar disso. */
export const DIAS_DE_RETENCAO_DO_AUDIO = 15;

/** Prazo do que se guarda sem abrir, à espera da resposta ao consentimento (#120). */
export const DIAS_DE_RETENCAO_DO_RELATO = 7;
export const limiteDaRetencao = (agora: Date) =>
  new Date(agora.getTime() - DIAS_DE_RETENCAO_DO_RELATO * 86_400_000);

/** Mudou o texto do consentimento? Mude também a versão. */
export const VERSAO_DO_CONSENTIMENTO = '2026-11-28.7';
export const PEDIDO_DE_CONSENTIMENTO =
  'Olá! Esta é uma mensagem automática da Produdoc. Para ajudar com seus documentos, ' +
  'precisamos guardar seus dados e usar nos nossos servidores. Suas fotos e seu áudio não são ' +
  'enviados a outras empresas para serem lidos ou transcritos. Se você aceitar, seus áudios ficam ' +
  `guardados por até ${DIAS_DE_RETENCAO_DO_AUDIO} dias e depois são apagados; o que foi dito ` +
  'continua escrito na sua ficha. Se você já contou sua história numa mensagem antes desta ' +
  'resposta, ela fica separada e só é aberta depois do seu SIM; com NÃO, ou sem resposta em ' +
  `${DIAS_DE_RETENCAO_DO_RELATO} dias, é apagada. Você aceita? Responda SIM ou NÃO, ` +
  'escrevendo ou por áudio. Se responder por áudio, ele só é usado para entender o seu sim ou não.';

export const ORIENTACAO_SEM_CONSENTIMENTO =
  'Tudo bem, não vamos anotar os dados da sua família. Para o crédito, em geral ' +
  `se pede: ${Object.values(NOME_SIMPLES).slice(0, 6).join('; ')}. Se mudar de ideia, escreva SIM.`;

export const PEDIDO_DE_EXCLUSAO_ANOTADO =
  'Anotamos o seu pedido para apagar os dados. Uma pessoa vai cuidar disso.';

const COM_ARQUIVO = Object.entries(NOME_SIMPLES).filter(([tipo]) => tipo !== 'consulta-embargo');
/** Opções numeradas, na ordem de `NOME_SIMPLES` (a consulta de embargo não é um arquivo da família). */
export const TIPOS_POR_NUMERO = COM_ARQUIVO.map(([tipo]) => tipo as TipoDeDocumento);
export function textoParaClassificarArquivo(
  opcoes: readonly { numero: number; nome: string }[],
): string {
  if (!opcoes.length) return 'Recebi o arquivo. Responda "ajuda" para falar com um técnico.';
  return `Recebi, mas não reconheci. Isso é o quê? Responda o número: ${opcoes
    .map(({ numero, nome }) => `${numero}) ${nome}`)
    .join('; ')}.`;
}

export const textoDeArquivoRecebido = (nome: string, outroLado: string, ficha: FichaFamilia) =>
  `Recebi ${nome}. Um técnico vai conferir.${outroLado} ${textoDoProximoPasso(ficha)}`;

export const ARQUIVO_GRANDE_DEMAIS =
  'Esse arquivo é grande demais. Pode mandar uma foto ou PDF de até 10 MB?';
export const FORMATO_NAO_ACEITO = 'Só consigo receber foto ou PDF. Pode mandar de novo?';
export const ARQUIVO_NAO_RECEBIDO = 'Não consegui receber o arquivo. Pode mandar de novo?';

/** O CPF vem como número; foto só é pedida dos documentos (#73). */
const COMO_MANDAR_O_CPF = 'Pode mandar escrito ou falado num áudio, um número de cada vez.';
export const CPF_ANOTADO = 'Anotei o seu CPF. Um técnico vai conferir.';
export const CPF_NAO_CONFERE = `Não consegui confirmar esse CPF. São 11 números. ${COMO_MANDAR_O_CPF}`;

const COMO_MANDAR_A_IDENTIDADE =
  'Pode mandar a foto da frente e do verso, ou uma foto só com o documento aberto.';
/** O bot não sabe se os dois lados aparecem: convida, sem exigir (#80). */
export const CONVITE_AO_OUTRO_LADO = 'Se faltou algum lado, pode mandar também.';

/** Fonte: fluxo da #89 (identificar a família antes dos documentos). */
export const PEDIDO_DO_NOME = 'Qual é o seu nome completo? Pode escrever ou falar num áudio.';
export const saudacaoPeloNome = (nome: string) => `Ótimo, olá ${nome.split(' ')[0]}.`;
export const PEDIDO_DE_CORRECAO_DA_IDENTIFICACAO = 'Tudo bem, vamos corrigir.';
/*
 * Intenção sobre CAF e CAR (#101). Só repete o que foi entendido e chama uma pessoa: não orienta.
 * Fonte: "regras fixas decidem; a IA só entende" —
 * https://github.com/fahgundin/desafio3-hackathon-impacthub/blob/main/pesquisa/analises/solucao-chatbot-whatsapp-publico-idoso.md
 */
const O_QUE_ENTENDI = {
  'consultar-caf': 'Entendi que você quer saber do seu CAF.',
  'fazer-caf': 'Entendi que você quer fazer o CAF.',
  'consultar-car': 'Entendi que você quer saber do seu CAR.',
  'fazer-car': 'Entendi que você quer fazer o CAR.',
} as const;
export const textoDaIntencao = (intencao: keyof typeof O_QUE_ENTENDI) =>
  `${O_QUE_ENTENDI[intencao]} Vou chamar um técnico para falar com você por aqui. ` +
  'Se não for isso, é só me dizer.';
export const textoAntesDoTecnico = (intencao: keyof typeof O_QUE_ENTENDI) =>
  `${O_QUE_ENTENDI[intencao]} Antes de chamar um técnico, preciso saber quem você é.`;
export const CHAMANDO_O_TECNICO = 'Pronto. Vou chamar um técnico para falar com você por aqui.';

/** Menu formatado para o WhatsApp (`*negrito*`). A ordem é a de `escolhaDoMenu`. */
export const textoDoMenu = (nome: string) =>
  [
    `Pronto, *${nome.split(' ')[0]}*! ✅`,
    '',
    'O que você quer fazer agora?',
    '',
    '*1* - Consultar meu CAF',
    '*2* - Fazer meu CAF',
    '*3* - Consultar meu CAR',
    '*4* - Fazer meu CAR',
    '',
    'Responda o número, escreva ou mande um áudio.',
  ].join('\n');

export const PEDIDO_PARA_REPETIR =
  'Não consegui entender o seu áudio. Pode mandar outro, falando com clareza, ' +
  'num lugar com menos barulho? Se preferir, mande uma mensagem de texto.';

/*
 * Coleta guiada (#12): uma pergunta curta por vez, sem jargão e sem orientar. Fonte: PROJETO.md,
 * princípios 1 e 2, e o teste do assistente que fez seis perguntas de uma vez —
 * https://github.com/fahgundin/desafio3-hackathon-impacthub/blob/main/pesquisa/analises/teste-raimundo-documentacao.md
 */
const COMO_RESPONDER = 'Pode escrever ou falar num áudio. Se não souber, diga: não sei.';
export const PERGUNTAS: Record<CampoDaColeta, string> = {
  areaHectares: `Quantos hectares tem a terra que a sua família usa? ${COMO_RESPONDER}`,
  tipoDePosse: `A terra é sua, arrendada, emprestada ou de assentamento? ${COMO_RESPONDER}`,
  atividades: `O que a sua família planta ou cria? ${COMO_RESPONDER}`,
  comunidade: `Qual é o nome da comunidade ou do lugar onde a família mora? ${COMO_RESPONDER}`,
  objetivo: `O que você quer fazer com o crédito? Conte do seu jeito. ${COMO_RESPONDER}`,
};
export const ANOTEI_O_QUE_CONTOU = 'Anotei o que você contou.';
export const NAO_LI_O_DE_ANTES =
  'Não consegui entender o que você mandou antes. Depois pode contar de novo.';

export function textoDoProximoPasso(ficha: FichaFamilia): string {
  const passo = ficha.proximoPasso();
  const primeiroNome = ficha.nomeResponsavel.split(' ')[0];
  if (ficha.precisaInformarNome) return PEDIDO_DO_NOME;
  if (ficha.precisaConfirmarIdentificacao) {
    return (
      `Confira: nome ${ficha.nomeResponsavel}, CPF ${ficha.cpf!.mascarado()}. ` +
      'Está certo? Responda SIM ou NÃO.'
    );
  }
  const campo = ficha.campoAPerguntar;
  if (campo) return PERGUNTAS[campo];
  // Sem itens no checklist (UF sem modelo ou tudo dispensado) não se pode dizer que está em dia.
  if (ficha.aguardandoEscolhaDoServico) return textoDoMenu(ficha.nomeResponsavel);
  if (ficha.checklist.ativos.length === 0) {
    return `${primeiroNome}, o técnico vai falar com você sobre o próximo passo.`;
  }
  if (!passo) {
    // Fonte (#53): PROJETO.md, "um passo por vez" e situações do documento (enviado não é conferido).
    return ficha.situacaoDoChecklist() === 'aguardando-conferencia'
      ? `${primeiroNome}, tem documento aguardando a conferência. Agora é com o técnico: você não precisa mandar de novo.`
      : `${primeiroNome}, o técnico já conferiu os documentos da lista e vai falar com você sobre o próximo passo. Isso ainda não é a aprovação do crédito.`;
  }
  if (passo.situacao === 'irregular') {
    return `${primeiroNome}, tem um problema com ${passo.nomeSimples}: ${passo.observacao ?? ''}. Responda "ajuda" que um técnico fala com você.`;
  }
  if (passo.id === 'cpf') {
    return `Ótimo, o próximo passo é o número do seu CPF. ${COMO_MANDAR_O_CPF}`;
  }
  const convite =
    passo.id === 'consulta-embargo'
      ? ''
      : passo.id === 'identidade'
        ? ` ${COMO_MANDAR_A_IDENTIDADE}`
        : ' Pode mandar uma foto aqui mesmo.';
  return `${primeiroNome}, o próximo passo é ${passo.nomeSimples}.${convite}`;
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
  linhaDeCredito: 'linha de crédito',
  objetivo: 'o que quer fazer',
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
  linhaDeCredito: (v) => v,
  objetivo: (v) => v,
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

/*
 * Roteamento do lead (#27). Fonte: issue #27 (exemplo do time, 2026-11-28) e
 * https://github.com/fahgundin/desafio3-hackathon-impacthub/blob/main/pesquisa/analises/analise-ideia-central-projeto.md
 * (fricção 13: entrar por uma instituição que o produtor conhece reduz golpe e desconfiança).
 */

/** Quem vai atender a família. O município só aparece quando a instituição atende nele. */
export const textoDoRoteamento = (instituicao: string, municipio?: string) =>
  `Seu cadastro foi para ${instituicao}${municipio ? `, em ${municipio}` : ''}. ` +
  'Uma pessoa de lá vai falar com você por aqui.';

/** Menção ambígua: uma pergunta só, com as opções numeradas. */
export const textoDaEscolhaDeInstituicao = (opcoes: readonly string[]) =>
  'Você falou de mais de um lugar. Qual deles vai cuidar do seu cadastro? ' +
  `Responda com o número:\n${opcoes.map((o, i) => `${i + 1}. ${o}`).join('\n')}`;

export const textoDaLocalizacaoRecebida = (municipio: string | undefined) =>
  municipio ? `Recebi sua localização: ${municipio}.` : 'Recebi sua localização.';
