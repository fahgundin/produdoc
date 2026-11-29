import {
  Cpf,
  NOMES_DOS_CAMPOS,
  emAndamento,
  pendenciasSemCar,
  type AtendimentoSemCar,
  type PendenciaSemCar,
  type RelacaoComATerra,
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
  const semCar = ficha.atendimentoSemCar;
  const noRoteiro = emAndamento(semCar);
  if (ficha.precisaInformarNome) return noRoteiro ? PEDIDO_DO_NOME_NO_ROTEIRO : PEDIDO_DO_NOME;
  if (noRoteiro && semCar.etapa === 'municipio') return PEDIDO_DO_MUNICIPIO;
  if (ficha.precisaConfirmarIdentificacao) {
    const cpf = ficha.cpf!.mascarado();
    return noRoteiro
      ? `Anotei seu CPF: ${cpf}. Seu nome é ${ficha.nomeResponsavel}. Está certo? Responda SIM ou NÃO.`
      : `Confira: nome ${ficha.nomeResponsavel}, CPF ${cpf}. Está certo? Responda SIM ou NÃO.`;
  }
  if (noRoteiro && !ficha.identificada && !semCar.cpfRecusado) return PEDIDO_DO_CPF_NO_ROTEIRO;
  // O roteiro do CAR não é travado pelos outros documentos (#96).
  if (emAndamento(semCar) && (ficha.identificada || semCar.cpfRecusado)) {
    return perguntaSemCar(ficha, semCar);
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
 * Roteiro de quem não tem CAR (#96): falas aprovadas na issue
 * https://github.com/fahgundin/produdoc/issues/96. Revisão humana obrigatória. Fontes:
 * https://www.sema.mt.gov.br/site/index.php/simcar
 * https://www.gov.br/car/pt-br/canais_atendimento/perguntas-frequentes/inscricao-no-car
 * Contatos:
 * https://www.sema.mt.gov.br/site/index.php/sema/noticias/6970-sema-inclui-boa-esperan%C3%A7a-do-norte-no-simcar-e-orienta-produtores-sobre-atualiza%C3%A7%C3%A3o-do-cadastro
 */
export const VERSAO_DA_ORIENTACAO_SEM_CAR = '2026-11-29.2';
export const CONTATO_DA_SEMA =
  'o WhatsApp (65) 3613-7288, os telefones (65) 3613-7282 e 3613-7267 e o e-mail ' +
  'atendimento.ccrar@sema.mt.gov.br';
export const PEDIDO_DO_NOME_NO_ROTEIRO = 'Qual é seu nome completo?';
export const PEDIDO_DO_MUNICIPIO = 'Em qual município fica a propriedade?';
export const PEDIDO_DO_CPF_NO_ROTEIRO =
  'Qual é o seu CPF? Pode digitar os números ou falar por áudio.';
export const CPF_NAO_CONFERE_NO_ROTEIRO =
  'Não consegui validar esse número de CPF. Pode conferir e enviar novamente os 11 números?';
export const SEM_CAR_ENTENDIDO = 'Certo, vamos cuidar do CAR.';
export const OBRIGADO = 'Obrigado.';
export const anoteiONome = (nome: string) => `Anotei ${nome}.`;
export const aPropriedadeFicaEm = (municipio: string) =>
  `Certo, a propriedade fica em ${municipio}, MT.`;
export const PEDIDO_DO_MUNICIPIO_DA_LOCALIDADE = 'Essa localidade fica em qual município?';
export const municipioAmbiguo = (nomes: readonly string[]) =>
  `Você está falando de ${nomes.join(' ou ')}, em Mato Grosso?`;
export const OUTRA_UF =
  'Por enquanto só atendo propriedades em Mato Grosso. Procure o órgão ambiental do seu estado.';
export const pedidoDoNomeCompleto = (nome: string) => `${nome}, pode me dizer seu nome completo?`;
export const REPRESENTACAO =
  'Entendi. A equipe precisa confirmar essa representação antes de liberar dados do cadastro ' +
  'dele. Você quer receber orientações gerais enquanto isso?';
export const SEM_CPF =
  'Tudo bem. Podemos continuar com orientações gerais. A parte do cadastro que precisa do CPF ' +
  'ficará pendente.';
export const COMO_IDENTIFICA_O_LOCAL =
  'Sem problema. Como você identifica esse local? Pode dizer a comunidade ou outra referência.';
export const UMA_PROPRIEDADE_POR_VEZ =
  'Vamos cuidar de uma por vez. Qual delas você quer verificar agora?';
export const RECUPERAR_CADASTRO =
  'Nesse caso, vamos tentar recuperar a referência do cadastro existente antes de orientar uma ' +
  'nova inscrição.\\n\\n' +
  'Anotei para uma pessoa falar com você por aqui.';
export const VOU_AJUDAR_A_ORGANIZAR =
  'Certo. Vou ajudar você a organizar o que precisa e encontrar o canal de atendimento.';
export const PRECISA_DE_ORIENTACAO_ESPECIFICA =
  'Esse caso precisa de orientação específica sobre quem deve fazer a inscrição. Confirme com o ' +
  'atendimento antes de seguir.';
export const ENTENDI = 'Entendi.';
export const SEM_PAPEL_DA_TERRA =
  'Anotei essa pendência. O atendimento precisa orientar como comprovar sua situação.';
export const anoteiOPapel = (a: AtendimentoSemCar) =>
  `Anotei que você tem ${oPapel(a)}. A equipe responsável precisa conferir se ` +
  `${ehMasculino(a) ? 'ele' : 'ela'} atende ao seu caso.`;
export const SEM_MAPA =
  'Anotei também essa pendência. Peça orientação sobre a identificação da área quando falar com ' +
  'o atendimento.';
export const O_QUE_PREPARAR =
  'Para começar, organize três coisas: sua identificação, os documentos da propriedade ou posse ' +
  'da terra e a identificação da área, com os dados do mapa. A lista exata precisa ser ' +
  'conferida para o seu caso.';
export const NAO_PRECISA_MANDAR =
  'Pode enviar os arquivos se quiser. Receber os arquivos aqui não faz a inscrição no CAR nem ' +
  'substitui a conferência dos documentos.';
export const NAO_FACO_O_CONTATO =
  'Por enquanto, posso preparar a mensagem para você copiar ou ler. Ainda não consigo fazer ' +
  'esse contato por você.';
export const SEM_CUSTO_NEM_PRAZO =
  'Não tenho uma informação confirmada sobre custo ou prazo. Confirme com o atendimento antes ' +
  'de contratar.';
export const SEM_UNIDADE_MAIS_PROXIMA =
  'Ainda não consigo confirmar qual unidade é a mais próxima. Não quero indicar um ' +
  'deslocamento sem essa confirmação.';
export const CAR_AINDA_NAO =
  'Ainda não. Organizamos seu atendimento e os próximos passos. A inscrição precisa ser feita ' +
  'pelo canal responsável.';
export const NAO_ENTENDI_ESSA_PARTE = 'Não consegui entender essa parte. Pode repetir ou escrever?';
export const querPausar = (assunto: string) =>
  `Você quer pausar este atendimento para falar de ${assunto}?`;
export const SALVEI_O_PLANO =
  'Salvei essas informações. Seu CAR continua marcado como pendente; ainda não foi feita uma ' +
  'inscrição.';
export const FALHA_AO_SALVAR_O_PLANO =
  'As orientações foram apresentadas, mas não consegui confirmar o salvamento da ficha. ' +
  'Responda SIM daqui a pouco para tentar de novo.';
export const PARA_QUE_O_CONSENTIMENTO =
  'Para guardar o que você informar e permitir que a equipe responsável acompanhe seu ' +
  'atendimento. Você permite esse uso?';
export const ANTES_DE_GUARDAR_O_ARQUIVO =
  'Antes de guardar esse documento, preciso da sua autorização para usar seus dados. Você ' +
  'permite?';
export const ORIENTACAO_DO_CAR_SEM_CONSENTIMENTO =
  'Tudo bem, não vamos anotar seus dados.\n\n' +
  `Para dúvidas sobre o CAR em Mato Grosso, a Sema publica ${CONTATO_DA_SEMA}.\n\n` +
  'Se mudar de ideia, escreva SIM.';

const RELACAO: Record<RelacaoComATerra, string> = {
  propria: 'a terra é sua',
  posse: 'você tem a posse',
  arrendada: 'a terra é arrendada',
  assentamento: 'a terra é de assentamento ou uso coletivo',
};
const PENDENCIA: Record<PendenciaSemCar, string> = {
  'orientacao-especifica': 'quem deve fazer a inscrição',
  'documento-da-terra': 'o documento da terra',
  mapa: 'a identificação da área (mapa)',
  identificacao: 'seu documento de identificação',
  conferencia: 'a conferência dos documentos',
};
const emLista = (itens: readonly string[]) =>
  itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}` : (itens[0] ?? '');
const oQueFalta = (a: AtendimentoSemCar) =>
  `orientação sobre ${emLista(pendenciasSemCar(a).map((p) => PENDENCIA[p])) || 'os documentos'}`;
const ehMasculino = (a: AtendimentoSemCar) =>
  !a.nomeDoDocumento || /^(documento|contrato|recibo|t[ií]tulo)/.test(a.nomeDoDocumento);
/** "uma declaração sobre a posse", "um contrato sobre a terra". */
function oPapel(a: AtendimentoSemCar): string {
  const nome = a.nomeDoDocumento ?? 'documento';
  const artigo = ehMasculino(a) ? 'um' : 'uma';
  return `${artigo} ${nome} sobre a ${a.relacao === 'posse' ? 'posse' : 'terra'}`;
}

/** O que a família disse ter ou não ter, sem copiar nada que ela não disse. */
function fatos(a: AtendimentoSemCar): string[] {
  return [
    a.documentoDaTerra === 'tem' && `tem ${oPapel(a)}`,
    a.documentoDaTerra === 'nao-tem' && 'não tem documento da terra',
    a.mapa === 'tem' && 'tem mapa ou planta',
    a.identificacao === 'tem' && 'tem a identificação',
  ].filter((t): t is string => !!t);
}

function mensagemParaOAtendimento(ficha: FichaFamilia, a: AtendimentoSemCar): string {
  const preciso = 'preciso de orientação sobre os documentos e a identificação da área.';
  const papel =
    a.documentoDaTerra === 'tem'
      ? `Tenho ${oPapel(a)}, mas ${preciso}`
      : a.documentoDaTerra === 'nao-tem'
        ? `Não tenho documento da terra e ${preciso}`
        : `P${preciso.slice(1)}`;
  return (
    `Olá. Minha propriedade fica em ${ficha.municipio}, ${ficha.uf}, e ainda não tem CAR. ` +
    `${papel} Qual é o procedimento e onde posso buscar ajuda?`
  );
}

export function resumoSemCar(ficha: FichaFamilia, a: AtendimentoSemCar): string {
  const feito = ehMasculino(a) ? 'o' : 'a';
  const papel = {
    tem: `${a.nomeDoDocumento ?? 'documento'} relatad${feito}, ainda não conferid${feito}`,
    'nao-tem': 'você informou que não tem',
    'nao-sabe': 'você não soube dizer',
  };
  const resumo = [
    '*Resumo do atendimento*',
    `Propriedade: ${a.imovel ?? 'não informada'} — ${ficha.municipio}/${ficha.uf}.`,
    'CAR: você informou que ainda não tem.',
    ...(a.documentoDaTerra ? [`Documento da terra: ${papel[a.documentoDaTerra]}.`] : []),
    `Pendência: ${oQueFalta(a)}.`,
    'Próximo passo: procurar o atendimento indicado.',
    'Contato: Sema-MT, WhatsApp (65) 3613-7288.',
  ].join('\n');
  return `${resumo}\n\nDepois desse contato, você pode voltar aqui e contar o que foi solicitado.`;
}

const possui = (a: AtendimentoSemCar) =>
  a.documentoDaTerra === 'tem' ? `, possui ${oPapel(a)}` : '';

/** Cada bloco separado por linha em branco sai como uma mensagem. */
function planoSemCar(ficha: FichaFamilia, a: AtendimentoSemCar): string {
  const ditos = fatos(a);
  return [
    ...(ditos.length
      ? [
          `Certo. Já temos registrado que você ${emLista(ditos)}, mas ainda precisa de ${oQueFalta(a)}.`,
        ]
      : []),
    `Para dúvidas sobre como iniciar o CAR em Mato Grosso, a Sema publica ${CONTATO_DA_SEMA}.`,
    'Esses são canais de orientação. Antes de se deslocar ou contratar um serviço, confirme ' +
      'quem pode atender sua inscrição e quais documentos levar.',
    `Ainda não tenho uma unidade local verificada para indicar em ${ficha.municipio}. Comece ` +
      'pelo canal estadual e pergunte qual atendimento atende sua região.',
    `Você pode enviar esta mensagem ao atendimento:\n“${mensagemParaOAtendimento(ficha, a)}”`,
    `Vou registrar que você ainda não tem CAR${possui(a)} e precisa de ${oQueFalta(a)}. O ` +
      'próximo passo é procurar o atendimento indicado. Está correto?',
  ].join('\n\n');
}

/** A pergunta da etapa em que o roteiro está. */
export function perguntaSemCar(ficha: FichaFamilia, a: AtendimentoSemCar): string {
  const artigo = /^(s[ií]tio|rancho)/i.test(a.imovel ?? '')
    ? 'do '
    : /^(ch[aá]cara|fazenda)/i.test(a.imovel ?? '')
      ? 'da '
      : 'de ';
  switch (a.etapa) {
    case 'municipio':
      return PEDIDO_DO_MUNICIPIO;
    case 'imovel':
      return 'Como você chama a propriedade ou o local onde trabalha?';
    case 'confirmar-imovel':
      return (
        `Vamos tratar ${artigo}${a.imovel}, em ${ficha.municipio}. Essa é a propriedade deste ` +
        'atendimento?'
      );
    case 'tem-car':
      return 'Você já tem o CAR dessa propriedade?';
    case 'nunca-fez':
      return 'Você nunca fez esse cadastro ou já fizeram para você e só está sem o número?';
    case 'relacao':
      return (
        'Qual é sua relação com essa terra? Ela é sua, você tem a posse, é arrendada ou faz ' +
        'parte de um assentamento?'
      );
    case 'documento-da-terra':
      return `Você tem algum documento que explique ${
        a.relacao === 'posse' ? 'essa posse' : 'sua relação com a terra'
      }?`;
    case 'mapa':
      return 'Você tem algum mapa, planta ou memorial da propriedade?';
    case 'identificacao':
      return `${O_QUE_PREPARAR}\n\nVocê tem seu documento de identificação disponível?`;
    case 'confirmar-plano':
      return planoSemCar(ficha, a);
    default:
      return CAR_AINDA_NAO;
  }
}

/** "Não entendi": a mesma etapa com palavras mais simples. */
export function explicacaoSemCar(ficha: FichaFamilia, a: AtendimentoSemCar): string {
  const simples: Partial<Record<AtendimentoSemCar['etapa'], string>> = {
    municipio: 'Quero saber o nome da cidade onde fica a terra.',
    imovel: 'Quero saber o nome do sítio, ou da comunidade onde ele fica.',
    'tem-car': 'O CAR é o cadastro ambiental da propriedade. Essa terra já tem?',
    relacao:
      'Quero saber como você passou a usar essa terra e quais documentos tem sobre ela. Pode ' +
      'contar do seu jeito.',
    mapa: 'Quero saber se existe algum desenho da terra, com o tamanho ou os limites.',
    identificacao: 'Quero saber se você está com seu RG ou sua CNH.',
  };
  return simples[a.etapa] ?? perguntaSemCar(ficha, a);
}
