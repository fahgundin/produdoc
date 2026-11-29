import {
  Cpf,
  ErroDeDominio,
  FichaFamilia,
  Telefone,
  codigoDeConviteNaFala,
  nomeCompletoNoTexto,
  type NomeDoCampo,
} from '@produdoc/dominio';
import { SEM_LOCALIZADOR, type LocalizadorDeMunicipio } from '../portas/localizador-de-municipio';
import type { MontadorDeChecklist } from '../montador-de-checklist';
import { SEM_LEITOR, type LeitorDeDocumento } from '../portas/leitor-de-documento';
import { SEM_DOWNLOAD, type ArmazemDeMidia } from '../portas/armazem-de-midia';
import {
  SEM_CLASSIFICADOR,
  type ClassificadorDeIntencao,
  type Intencao,
} from '../portas/classificador-de-intencao';
import type { DescarteDeAudio } from '../portas/descarte-de-audio';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Mensageiro } from '../portas/mensageiro';
import type { RegistroDeTranscricoes } from '../portas/registro-de-transcricoes';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import type { Transcricao, Transcritor } from '../portas/transcritor';
import type {
  RegistrarRelatoDoAgricultor,
  ResultadoDoRelato,
} from './registrar-relato-do-agricultor';
import {
  ANOTEI_O_QUE_CONTOU,
  NAO_LI_O_DE_ANTES,
  limiteDaRetencao,
  ARQUIVO_GRANDE_DEMAIS,
  ARQUIVO_NAO_RECEBIDO,
  CONVITE_AO_OUTRO_LADO,
  CPF_ANOTADO,
  DADOS_CONFIRMADOS,
  PEDIDO_DE_CORRECAO,
  textoDaDevolutiva,
  textoDaMinhaFicha,
  CPF_NAO_CONFERE,
  FORMATO_NAO_ACEITO,
  PEDIDO_DE_CORRECAO_DA_IDENTIFICACAO,
  saudacaoPeloNome,
  textoDeArquivoRecebido,
  textoParaClassificarArquivo,
  TIPOS_POR_NUMERO,
  ORIENTACAO_SEM_CONSENTIMENTO,
  PEDIDO_DE_CONSENTIMENTO,
  PEDIDO_DE_EXCLUSAO_ANOTADO,
  PEDIDO_PARA_REPETIR,
  VERSAO_DO_CONSENTIMENTO,
  textoDaIntencao,
  textoAntesDoTecnico,
  CHAMANDO_O_TECNICO,
  textoDoProximoPasso,
  textoDaLocalizacaoRecebida,
} from './textos';
import { CITA_CAF, CITA_CAR, escolhaDoMenu } from './escolha-do-menu';
import { simOuNao } from './sim-ou-nao';
import type { EnviarRespostas } from './enviar-respostas';
import type { ValidarCadastro } from './validar-cadastro';
import type { RotearLead } from './rotear-lead';

type Responder = (ficha: FichaFamilia, texto: string) => Promise<string | undefined>;

/** `id`: identificador da mensagem no WhatsApp; a mesma mensagem pode ser entregue mais de uma vez. */
export type MensagemRecebida =
  | { tipo: 'texto'; id?: string; telefone: string; nomePerfil?: string; texto: string }
  | {
      tipo: 'audio';
      id?: string;
      telefone: string;
      nomePerfil?: string;
      referenciaDoAudio: string;
      /** Informada pelo WhatsApp; ausente para arquivos postos à mão. */
      duracaoSegundos?: number;
    }
  /** Foto ou PDF; `referencia` é o id da mensagem, ainda não baixada. */
  | { tipo: 'arquivo'; id?: string; telefone: string; nomePerfil?: string; referencia: string }
  /** Localização do WhatsApp (#27). A coordenada é dado pessoal: fica só na ficha. */
  | {
      tipo: 'localizacao';
      id?: string;
      telefone: string;
      nomePerfil?: string;
      latitude: number;
      longitude: number;
    };

export type ResultadoDoAtendimento =
  | { acao: 'ficha-criada'; fichaId: string }
  | { acao: 'proximo-passo-enviado'; fichaId: string }
  | { acao: 'aguardando-consentimento'; fichaId: string }
  | { acao: 'consentimento-registrado'; fichaId: string }
  | { acao: 'consentimento-recusado'; fichaId: string }
  | { acao: 'exclusao-solicitada'; fichaId: string }
  | { acao: 'documento-recebido'; fichaId: string }
  | { acao: 'documento-a-identificar'; fichaId: string }
  | { acao: 'arquivo-recusado'; fichaId: string }
  | { acao: 'audio-nao-entendido'; fichaId: string }
  | { acao: 'localizacao-recebida'; fichaId: string }
  | { acao: 'encaminhado-para-humano'; fichaId: string; texto: string }
  /** A mensagem foi registrada, mas a resposta do bot não saiu (`motivo` é o erro do envio, sem o texto). */
  | { acao: 'recebida-sem-resposta'; fichaId: string; motivo: string }
  | { acao: 'ignorada'; motivo: string };

const PEDIDOS_DE_AJUDA = /\b(ajuda|socorro|n[aã]o entendi|falar com algu[eé]m|medo)\b/i;
// Estritos de propósito: só uma resposta inequívoca vale como consentimento.
const ACEITE = /^\s*(sim|aceito)([\s,.!]+(sim|eu aceito|aceito))*[\s.!]*$/i;
const RECUSA = /^\s*n[aã]o([\s,.!]+(n[aã]o( aceito)?|aceito))*[\s.!]*$/i;
/** Antes do aceite só se ouve áudio curto: o bastante para um sim ou um não. */
const SEGUNDOS_MAXIMOS_ANTES_DO_ACEITE = 10;
/** Abaixo disso, o que se ouviu antes do aceite é ignorado e a pergunta se repete. */
const CONFIANCA_MINIMA_PARA_CONSENTIMENTO = 0.5;
const MINHA_FICHA = /\bminha ficha\b/i;
/** NÃO à devolutiva, com ou sem a correção na sequência. "Não sei" não é um não. */
const NEGACAO = /^\s*(n[aã]o(?!\s+sei)(?![\p{L}])|(est[aá]\s+)?errado)[\s,.!:;-]*/iu;
const PEDIDO_DE_EXCLUSAO = /(apag|exclu)\S*.*\bdados\b/i;
const CHAMAR_PESSOA = 'Certo. Vou chamar uma pessoa para falar com você por aqui.';
const PEDIU_AJUDA_SEM_ACEITE = '[pediu ajuda antes do consentimento]';
const NOME_PROVISORIO = 'Agricultor(a)';
/** Um pedido de ajuda desse tamanho traz mais que o pedido: vale ler. */
const PALAVRAS_DE_UMA_HISTORIA = 12;
/** Resposta curta a uma pergunta da coleta: pula e deixa para o intermediário. */
const NAO_SABE_RESPONDER =
  /^\s*(n[aã]o sei|sei n[aã]o|n[aã]o lembro|n[aã]o tenho certeza|pular|pula)(?![\p{L}])[^?]{0,30}$/iu;
/** Menos que isso ("sim", "oi", "2") não vale uma ida ao modelo. */
const PALAVRAS_MINIMAS_PARA_CLASSIFICAR = 3;
/** Com um pedido esperando a identificação, depois disso o técnico é chamado assim mesmo. */
const TENTATIVAS_DE_IDENTIFICACAO = 2;

const temArquivo = (ficha: FichaFamilia, itemId: string) =>
  !!ficha.checklist.item(itemId)?.anexos?.length;

/**
 * Só lê um número como CPF se ele ainda falta e é o próximo passo, ou se a pessoa disse "CPF":
 * outros números longos (telefone, por exemplo) não são tomados por CPF.
 */
function cpfNaMensagem(ficha: FichaFamilia, texto: string) {
  const situacao = ficha.checklist.item('cpf')?.situacao;
  if (situacao !== 'pendente' && situacao !== 'irregular') return undefined;
  if (ficha.proximoPasso()?.id !== 'cpf' && !/\bcpf\b/i.test(texto)) return undefined;
  return Cpf.procurarEmTexto(texto);
}

/**
 * A mensagem parece contar a história: texto longo, ou áudio longo demais para ser um SIM ou NÃO.
 * Pedido de apagar dados não conta.
 */
function pareceHistoria(
  mensagem: MensagemRecebida,
): mensagem is Extract<MensagemRecebida, { tipo: 'texto' | 'audio' }> {
  if (mensagem.tipo === 'arquivo' || mensagem.tipo === 'localizacao') return false;
  if (mensagem.tipo === 'audio')
    return (mensagem.duracaoSegundos ?? 0) > SEGUNDOS_MAXIMOS_ANTES_DO_ACEITE;
  const { texto } = mensagem;
  return (
    texto.trim().split(/\s+/).length >= PALAVRAS_DE_UMA_HISTORIA && !PEDIDO_DE_EXCLUSAO.test(texto)
  );
}

/**
 * Sem aceite, só se ouve quem recebeu a pergunta e ainda não respondeu, e só áudio curto.
 * Quem já disse NÃO precisa escrever para mudar de ideia.
 */
function podeOuvir(ficha: FichaFamilia, audio: { duracaoSegundos?: number }): boolean {
  return (
    !!ficha.consentimentoPedidoEm &&
    !ficha.consentimento &&
    (audio.duracaoSegundos ?? 0) <= SEGUNDOS_MAXIMOS_ANTES_DO_ACEITE
  );
}

/** O que vai para a linha do tempo quando não deu para transcrever. */
const AUDIO_NAO_ENTENDIDO = '[áudio não entendido]';

/**
 * Atende uma mensagem que chegou pelo WhatsApp.
 * - Número desconhecido: cria ficha rascunho só com o telefone e pede o consentimento.
 * - Sem aceite: não lê nem extrai nada. Só o áudio curto de quem ainda não respondeu é
 *   transcrito, para entender a resposta, e a cópia local é descartada em seguida. Texto longo ou
 *   áudio maior enviado antes da resposta fica retido sem ser aberto (#120): no SIM é lido; no NÃO,
 *   no pedido de exclusão ou no fim do prazo é apagado.
 * - História com aceite, antes de a ficha virar lead: a ficha aparece na fila como possível lead, com
 *   o selo de interpretando até o fim do atendimento (#125).
 * - "Apagar meus dados": revoga o aceite e registra o pedido para o intermediário.
 * - Áudio que não deu para transcrever: pede para repetir ou escrever.
 * - Pedido de ajuda: encaminha para uma pessoa (o bot resolve o simples e passa o resto adiante).
 * - CPF escrito ou falado, quando é o que se pede (ou a pessoa diz "CPF"): entra na ficha para
 *   conferência; o número não fica na conversa nem na transcrição e não vai ao extrator.
 * - Intenção sobre CAF ou CAR, ou pedido de ajuda dito de outro jeito (classificador local, #101):
 *   responde com texto curado e chama uma pessoa. Sem classificador, ou se ele falhar, nada muda.
 * - Técnico conversando (#124): o bot não responde nem extrai nada; só guarda e destaca. Pedido de
 *   apagar dados e a resposta ao consentimento continuam valendo.
 * - "Minha ficha": devolve o resumo da ficha e o próximo passo.
 * - Coleta guiada (#12): o que for contado antes da identificação fica anotado e volta depois dela;
 *   depois, uma pergunta por vez só sobre o que falta, com as respostas confirmadas no fim.
 * - Demais casos: o que o agricultor contou vira rascunho nos dados cadastrais (RegistrarRelato...).
 *   Se algo foi anotado, a resposta é a devolutiva (SIM confirma, NÃO reabre); senão, o próximo
 *   passo, um por vez.
 */
export class AtenderMensagemWhatsApp {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly mensageiro: Mensageiro,
    private readonly transcritor: Transcritor,
    private readonly transcricoes: RegistroDeTranscricoes,
    private readonly descarte: DescarteDeAudio,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
    private readonly relato: RegistrarRelatoDoAgricultor,
    /** Valida o cadastro quando os campos mínimos chegam (#26). Opcional: sem ele, nada é validado. */
    private readonly validar?: ValidarCadastro,
    private readonly midia: ArmazemDeMidia = SEM_DOWNLOAD,
    private readonly leitor: LeitorDeDocumento = SEM_LEITOR,
    /**
     * Passa as respostas pela caixa de saída (#47): a que falha é reenviada sem refazer o atendimento.
     * Sem ele, ou sem `id` na mensagem (debug), o envio é direto e uma falha não tem nova tentativa.
     */
    private readonly respostas?: EnviarRespostas,
    private readonly montador?: MontadorDeChecklist,
    private readonly classificador: ClassificadorDeIntencao = SEM_CLASSIFICADOR,
    /** Roteia o lead depois da validação (#27). Opcional: sem ele, o lead fica na fila geral. */
    private readonly rotear?: RotearLead,
    private readonly localizador: LocalizadorDeMunicipio = SEM_LOCALIZADOR,
  ) {}

  async executar(mensagem: MensagemRecebida): Promise<ResultadoDoAtendimento> {
    try {
      return await this.atender(mensagem);
    } finally {
      // Aconteça o que acontecer, o selo "interpretando a história" não fica preso (#125).
      await this.concluirInterpretacao(mensagem.telefone);
    }
  }

  private async concluirInterpretacao(numero: string): Promise<void> {
    let telefone: string;
    try {
      telefone = Telefone.criar(numero).valor;
    } catch {
      return;
    }
    const ficha = await this.repositorio.buscarPorTelefone(telefone);
    if (ficha?.concluirInterpretacao(this.relogio.agora())) await this.repositorio.salvar(ficha);
  }

  private async atender(mensagem: MensagemRecebida): Promise<ResultadoDoAtendimento> {
    const responder = this.criarResponder(mensagem);
    let telefone: string;
    try {
      telefone = Telefone.criar(mensagem.telefone).valor;
    } catch (erro) {
      if (erro instanceof ErroDeDominio) return { acao: 'ignorada', motivo: erro.codigo };
      throw erro;
    }

    // Entrega repetida: já está na linha do tempo, não registra nem responde de novo.
    const primeira = await this.repositorio.buscarPorTelefone(telefone);
    if (mensagem.id && primeira?.jaRegistrouMensagem(mensagem.id)) {
      if (primeira.botPausado(this.relogio.agora())) {
        return { acao: 'ignorada', motivo: 'MENSAGEM_JA_PROCESSADA' };
      }
      // Nova tentativa depois de uma interrupção entre gravar a mensagem e agendar a resposta: sem
      // intenção de resposta na caixa, o agricultor ficou sem retorno. Manda o próximo passo (a
      // mensagem já está na ficha e nada é registrado de novo).
      if (this.respostas && !(await this.respostas.existe(`${mensagem.id}:resposta:1`))) {
        const pendentes = primeira.devolutivaPendente;
        const falha = await responder(
          primeira,
          pendentes.length ? textoDaDevolutiva(primeira, pendentes) : textoDoProximoPasso(primeira),
        );
        return falha
          ? { acao: 'recebida-sem-resposta', fichaId: primeira.id, motivo: falha }
          : { acao: 'proximo-passo-enviado', fichaId: primeira.id };
      }
      return { acao: 'ignorada', motivo: 'MENSAGEM_JA_PROCESSADA' };
    }
    const agora = () => this.relogio.agora();
    // Cada mensagem recebida (com aceite) e cada resposta do bot entram na linha do tempo (#21).
    // A recebida é salva antes de responder: se o envio falhar, a mensagem não se perde.

    if (!primeira) {
      const ficha = FichaFamilia.criar({
        id: this.ids.novo(),
        nomeResponsavel: NOME_PROVISORIO,
        telefone,
        municipio: '',
        uf: 'MT',
        origem: 'whatsapp',
        agora: agora(),
      });
      await this.montador?.aplicar(ficha, agora(), 'sistema');
      this.anotarConvite(ficha, mensagem);
      // A história contada já no primeiro contato fica guardada sem ser ouvida (#120).
      const retida = this.reter(ficha, mensagem);
      await this.repositorio.salvar(ficha);
      if (mensagem.tipo === 'audio' && !retida) {
        await this.descarte.descartar(mensagem.referenciaDoAudio);
      }
      const falha = await this.pedirConsentimento(ficha, responder);
      return falha
        ? { acao: 'recebida-sem-resposta', fichaId: ficha.id, motivo: falha }
        : { acao: 'ficha-criada', fichaId: ficha.id };
    }

    // O código do QR vale mesmo antes do aceite: é da instituição, não da família (#27).
    if (this.anotarConvite(primeira, mensagem)) await this.repositorio.salvar(primeira);

    // Só se baixa o que pode ser ouvido; número novo não chega aqui.
    if (mensagem.tipo === 'audio' && (primeira.consentiu || podeOuvir(primeira, mensagem))) {
      mensagem = { ...mensagem, referenciaDoAudio: await this.baixar(mensagem.referenciaDoAudio) };
    }

    if (!primeira.consentiu) return this.atenderSemConsentimento(primeira, mensagem, responder);

    // Se uma falha interrompeu o SIM, o que ficou guardado é lido agora.
    if (primeira.relatosRetidos.length) {
      await this.lerRetidos(primeira.id);
      return this.atender(mensagem);
    }

    if (mensagem.tipo === 'localizacao')
      return this.receberLocalizacao(primeira, mensagem, responder);

    if (mensagem.tipo === 'arquivo' && primeira.botPausado(agora())) {
      return this.guardarArquivoParaOTecnico(primeira, mensagem);
    }
    if (mensagem.tipo === 'arquivo')
      return this.receberArquivo(primeira, mensagem.referencia, responder);

    // Antes de transcrever, a ficha já aparece na fila como possível lead (#125).
    if (pareceHistoria(mensagem)) {
      primeira.receberHistoria(agora());
      if (primeira.interpretandoHistoria) await this.repositorio.salvar(primeira);
    }

    const transcricao =
      mensagem.tipo === 'audio' ? await this.tentarTranscrever(mensagem.referenciaDoAudio) : null;
    const naoEntendido = mensagem.tipo === 'audio' && !transcricao;
    const texto =
      mensagem.tipo === 'texto' ? mensagem.texto : (transcricao?.texto ?? AUDIO_NAO_ENTENDIDO);
    const pausado = primeira.botPausado(agora());
    const intencao = naoEntendido || pausado ? undefined : await this.entender(texto);
    // Transcrever e classificar demoram: relê a ficha para não gravar por cima de quem escreveu nesse tempo.
    const existente =
      (mensagem.tipo === 'audio' || intencao
        ? await this.repositorio.buscarPorTelefone(telefone)
        : primeira) ?? primeira;
    if (!naoEntendido && PEDIDO_DE_EXCLUSAO.test(texto))
      return this.registrarExclusao(existente, responder);
    // Relida a ficha: o técnico pode ter escrito enquanto se transcrevia.
    if (existente.botPausado(agora())) {
      return this.guardarParaOTecnico(existente, mensagem, texto, transcricao);
    }
    const numero = /^\s*([1-9]\d*)[\s.)]*$/.exec(texto)?.[1];
    const opcoes = existente.opcoesDosArquivos ?? TIPOS_POR_NUMERO;
    const escolhido = numero ? opcoes[Number(numero) - 1] : undefined;
    if (
      existente.arquivosSemTipo.length &&
      escolhido &&
      existente.checklist.ativos.some((i) => i.id === escolhido)
    ) {
      const primeiros = !temArquivo(existente, escolhido);
      existente.classificarArquivosSemTipo(escolhido, agora());
      return this.confirmarRecebimento(existente, escolhido, primeiros, responder);
    }

    // Resposta à pergunta "qual instituição?" (#27): o número ou o nome de uma das opções.
    const instituicao = naoEntendido
      ? undefined
      : await this.rotear?.opcaoEscolhida(existente, texto);
    if (instituicao) {
      existente.registrarMensagemRecebida(
        {
          texto,
          formato: mensagem.tipo === 'audio' ? 'transcricao' : 'texto',
          encaminhada: false,
          ...(mensagem.id ? { idExterno: mensagem.id } : {}),
        },
        agora(),
      );
      await this.repositorio.salvar(existente);
      await this.guardar(existente.id, mensagem, transcricao);
      const aviso = await this.rotear!.confirmarEscolha(existente.id, instituicao);
      const atual = (await this.repositorio.buscarPorId(existente.id)) ?? existente;
      const proximo = textoDoProximoPasso(atual);
      const falha = await responder(atual, aviso ? `${aviso} ${proximo}` : proximo);
      return falha
        ? { acao: 'recebida-sem-resposta', fichaId: existente.id, motivo: falha }
        : { acao: 'proximo-passo-enviado', fichaId: existente.id };
    }

    const formato = mensagem.tipo === 'audio' ? 'transcricao' : 'texto';
    const pediuAjuda = !naoEntendido && (PEDIDOS_DE_AJUDA.test(texto) || intencao === 'ajuda');
    const escolha =
      !naoEntendido && existente.aguardandoEscolhaDoServico ? escolhaDoMenu(texto) : undefined;
    const assunto = pediuAjuda || intencao === 'ajuda' ? undefined : (escolha ?? intencao);
    // Antes do técnico, é preciso saber quem é: o pedido espera o nome e o CPF.
    if (assunto) existente.pedirServico(assunto, !existente.identificada, agora());
    const encaminhada = pediuAjuda || (!!assunto && existente.identificada);
    const idExterno = mensagem.id ? { idExterno: mensagem.id } : {};

    const achado = naoEntendido || encaminhada ? undefined : cpfNaMensagem(existente, texto);
    if (achado) {
      return this.receberCpf(existente, achado, { formato, ...idExterno }, responder);
    }

    if (!naoEntendido && existente.precisaConfirmarIdentificacao) {
      const resposta = simOuNao(texto);
      const correta = resposta === 'sim';
      if (resposta) {
        const pedido = existente.pedidoDeServico;
        const chamar = correta && !!pedido?.aguardandoIdentificacao;
        existente.registrarMensagemRecebida(
          { texto, formato, encaminhada: encaminhada || chamar, ...idExterno },
          agora(),
        );
        existente.responderIdentificacao(correta, agora());
        // O que a família contou antes de se identificar volta agora, numa mensagem só.
        const contado = correta && !chamar ? existente.respostasAConfirmar : [];
        if (contado.length) existente.pedirConfirmacaoDosDados(contado, agora());
        if (chamar) existente.pedirServico(pedido.servico, false, agora());
        await this.repositorio.salvar(existente);
        await this.guardar(existente.id, mensagem, transcricao);
        const proximo = textoDoProximoPasso(existente);
        const falha = await responder(
          existente,
          contado.length
            ? textoDaDevolutiva(existente, contado)
            : !correta
              ? `${PEDIDO_DE_CORRECAO_DA_IDENTIFICACAO} ${proximo}`
              : chamar
                ? `${CHAMANDO_O_TECNICO} ${proximo}`
                : proximo,
        );
        if (falha) return { acao: 'recebida-sem-resposta', fichaId: existente.id, motivo: falha };
        return chamar
          ? { acao: 'encaminhado-para-humano', fichaId: existente.id, texto }
          : { acao: 'proximo-passo-enviado', fichaId: existente.id };
      }
    }

    const nome =
      !naoEntendido && !encaminhada && existente.precisaInformarNome
        ? nomeCompletoNoTexto(texto)
        : undefined;
    // Mensagem que não adiantou a identificação (nem é o próprio pedido) conta como tentativa.
    const tentativas =
      nome || assunto || pediuAjuda ? 0 : existente.contarTentativaDeIdentificacao(agora());
    const desistir = tentativas >= TENTATIVAS_DE_IDENTIFICACAO;
    existente.registrarMensagemRecebida(
      { texto, formato, encaminhada: encaminhada || desistir, ...idExterno },
      agora(),
    );
    if (desistir) existente.pedirServico(existente.pedidoDeServico!.servico, false, agora());
    if (nome) existente.informarNome(nome, agora());
    await this.repositorio.salvar(existente);
    if (desistir) {
      await this.guardar(existente.id, mensagem, transcricao);
      const falha = await responder(existente, CHAMANDO_O_TECNICO);
      return falha
        ? { acao: 'recebida-sem-resposta', fichaId: existente.id, motivo: falha }
        : { acao: 'encaminhado-para-humano', fichaId: existente.id, texto };
    }
    if (nome) {
      await this.guardar(existente.id, mensagem, transcricao);
      const falha = await responder(
        existente,
        `${saudacaoPeloNome(nome)} ${textoDoProximoPasso(existente)}`,
      );
      return falha
        ? { acao: 'recebida-sem-resposta', fichaId: existente.id, motivo: falha }
        : { acao: 'proximo-passo-enviado', fichaId: existente.id };
    }
    if (naoEntendido) {
      const falha = await responder(existente, PEDIDO_PARA_REPETIR);
      return falha
        ? { acao: 'recebida-sem-resposta', fichaId: existente.id, motivo: falha }
        : { acao: 'audio-nao-entendido', fichaId: existente.id };
    }
    await this.guardar(existente.id, mensagem, transcricao);
    // Pedido de ajuda vai para uma pessoa; nos demais casos o relato vira rascunho antes da resposta.
    const referencia = mensagem.tipo === 'audio' ? mensagem.referenciaDoAudio : undefined;
    // Quem pede ajuda no meio de uma história não precisa contá-la de novo.
    if (pediuAjuda && texto.trim().split(/\s+/).length >= PALAVRAS_DE_UMA_HISTORIA)
      await this.registrarRelato(existente.id, texto, mensagem.tipo, referencia);
    const resposta = pediuAjuda
      ? CHAMAR_PESSOA
      : assunto
        ? await this.responderAoAssunto(existente.id, assunto, texto, mensagem.tipo, referencia)
        : await this.responderAoRelato(existente.id, texto, mensagem.tipo, referencia);
    const atual = (await this.repositorio.buscarPorId(existente.id)) ?? existente;
    if (await this.tecnicoAssumiu(atual)) {
      return { acao: 'encaminhado-para-humano', fichaId: existente.id, texto };
    }
    const falha = await responder(atual, resposta);
    if (falha) return { acao: 'recebida-sem-resposta', fichaId: existente.id, motivo: falha };
    return encaminhada
      ? { acao: 'encaminhado-para-humano', fichaId: existente.id, texto }
      : { acao: 'proximo-passo-enviado', fichaId: existente.id };
  }

  /** Só vale intenção de CAF ou CAR se a fala citar o assunto: o modelo às vezes chuta. */
  private async entender(texto: string): Promise<Intencao | undefined> {
    if (texto.trim().split(/\s+/).length < PALAVRAS_MINIMAS_PARA_CLASSIFICAR) return undefined;
    // Pedido de apagar dados e de ajuda já são decididos por regra.
    if (PEDIDO_DE_EXCLUSAO.test(texto) || PEDIDOS_DE_AJUDA.test(texto)) return undefined;
    const intencao = await this.classificador.classificar(texto).catch(() => undefined);
    if (intencao?.endsWith('-caf') && !CITA_CAF.test(texto)) return undefined;
    if (intencao?.endsWith('-car') && !CITA_CAR.test(texto)) return undefined;
    return intencao;
  }

  /**
   * A fala ainda vira rascunho, mas a resposta é a do assunto: sem outra pergunta na mesma mensagem,
   * e a devolutiva pendente é encerrada para um "sim" posterior não confirmar sem querer.
   */
  private async responderAoAssunto(
    fichaId: string,
    assunto: Exclude<Intencao, 'ajuda'>,
    texto: string,
    tipo: 'audio' | 'texto',
    referenciaDoAudio?: string,
  ): Promise<string> {
    const ficha = (await this.repositorio.buscarPorId(fichaId))!;
    if (ficha.devolutivaPendente.length) {
      ficha.encerrarDevolutiva(this.relogio.agora());
      await this.repositorio.salvar(ficha);
    }
    await this.registrarRelato(fichaId, texto, tipo, referenciaDoAudio);
    const atual = (await this.repositorio.buscarPorId(fichaId))!;
    return atual.identificada
      ? textoDaIntencao(assunto)
      : `${textoAntesDoTecnico(assunto)} ${textoDoProximoPasso(atual)}`;
  }

  /** Trata a resposta à devolutiva e o relato; devolve o texto a mandar ao agricultor. */
  private async responderAoRelato(
    fichaId: string,
    texto: string,
    tipo: 'audio' | 'texto',
    referenciaDoAudio?: string,
  ): Promise<string> {
    const ler = async () => (await this.repositorio.buscarPorId(fichaId))!;
    const ficha = await ler();
    if (MINHA_FICHA.test(texto)) return textoDaMinhaFicha(ficha);

    let relato = texto;
    let contestou = false;
    // Só é resposta à pergunta quando não havia um "Está certo?" no ar.
    const perguntado = ficha.devolutivaPendente.length ? undefined : ficha.campoAPerguntar;
    if (perguntado && NAO_SABE_RESPONDER.test(texto)) {
      ficha.pularPergunta(perguntado, this.relogio.agora());
      return this.seguirColeta(ficha);
    }
    if (ficha.devolutivaPendente.length) {
      const confirmacao = simOuNao(texto);
      if (confirmacao === 'sim') {
        ficha.responderDevolutiva(true, this.relogio.agora());
        await this.repositorio.salvar(ficha);
        await this.validarSemDerrubar(fichaId);
        return `${DADOS_CONFIRMADOS} ${textoDoProximoPasso(await ler())}`;
      }
      contestou = confirmacao === 'nao' || NEGACAO.test(texto);
      if (contestou) {
        ficha.responderDevolutiva(false, this.relogio.agora());
        // Um "não" puro não traz correção para extrair.
        relato = confirmacao === 'nao' ? '' : texto.replace(NEGACAO, '');
      } else {
        ficha.encerrarDevolutiva(this.relogio.agora());
      }
      await this.repositorio.salvar(ficha);
    }

    const { registrados } = await this.registrarRelato(
      fichaId,
      relato,
      tipo,
      referenciaDoAudio,
      perguntado,
    );
    const atual = await ler();
    // Antes de saber quem é, só anota: a devolutiva vem depois do nome e do CPF.
    if (atual.precisaInformarNome || atual.precisaConfirmarIdentificacao) {
      return registrados.length
        ? `${ANOTEI_O_QUE_CONTOU} ${textoDoProximoPasso(atual)}`
        : textoDoProximoPasso(atual);
    }
    if (perguntado) {
      // Contou mais do que se perguntou: mostra logo o que foi entendido.
      if (registrados.some((c) => c !== perguntado)) return this.devolver(atual, registrados);
      if (!registrados.length) atual.contarRespostaNaoEntendida(perguntado, this.relogio.agora());
      return this.seguirColeta(atual);
    }
    if (registrados.length) return this.devolver(atual, registrados);
    return contestou ? PEDIDO_DE_CORRECAO : textoDoProximoPasso(atual);
  }

  private async devolver(ficha: FichaFamilia, campos: readonly NomeDoCampo[]): Promise<string> {
    ficha.pedirConfirmacaoDosDados(campos, this.relogio.agora());
    await this.repositorio.salvar(ficha);
    return textoDaDevolutiva(ficha, campos);
  }

  /** Próxima pergunta; acabadas as perguntas, confirma de uma vez o que foi respondido. */
  private async seguirColeta(ficha: FichaFamilia): Promise<string> {
    const respostas = ficha.campoAPerguntar ? [] : ficha.respostasAConfirmar;
    if (respostas.length) return this.devolver(ficha, respostas);
    await this.repositorio.salvar(ficha);
    return textoDoProximoPasso(ficha);
  }

  /** Na linha do tempo fica só o CPF mascarado; a fala e a transcrição não são guardadas. */
  private async receberCpf(
    ficha: FichaFamilia,
    achado: NonNullable<ReturnType<typeof Cpf.procurarEmTexto>>,
    mensagem: { formato: 'texto' | 'transcricao'; idExterno?: string },
    responder: Responder,
  ): Promise<ResultadoDoAtendimento> {
    const cpf = 'cpf' in achado ? achado.cpf : undefined;
    if (ficha.devolutivaPendente.length) ficha.encerrarDevolutiva(this.relogio.agora());
    const anotado = !!cpf && ficha.informarCpf(cpf, this.relogio.agora());
    const tentativas = cpf ? 0 : ficha.contarTentativaDeIdentificacao(this.relogio.agora());
    const desistir = tentativas >= TENTATIVAS_DE_IDENTIFICACAO;
    if (desistir) ficha.pedirServico(ficha.pedidoDeServico!.servico, false, this.relogio.agora());
    const encaminhada = (!!cpf && !anotado) || desistir;
    const marca = cpf ? `[CPF informado: ${cpf.mascarado()}]` : '[número de CPF não reconhecido]';
    ficha.registrarMensagemRecebida(
      { ...mensagem, texto: marca, encaminhada },
      this.relogio.agora(),
    );
    await this.repositorio.salvar(ficha);
    // A marca começa com "[": nada vai ao extrator, mas a validação do cadastro roda.
    if (anotado) await this.registrarRelato(ficha.id, marca, 'texto');
    const atual = (await this.repositorio.buscarPorId(ficha.id)) ?? ficha;
    const resposta = desistir
      ? CHAMANDO_O_TECNICO
      : encaminhada
        ? CHAMAR_PESSOA
        : anotado
          ? `${CPF_ANOTADO} ${textoDoProximoPasso(atual)}`
          : CPF_NAO_CONFERE;
    const falha = await responder(atual, resposta);
    if (falha) return { acao: 'recebida-sem-resposta', fichaId: ficha.id, motivo: falha };
    if (encaminhada) return { acao: 'encaminhado-para-humano', fichaId: ficha.id, texto: marca };
    return { acao: anotado ? 'documento-recebido' : 'proximo-passo-enviado', fichaId: ficha.id };
  }

  private async atenderSemConsentimento(
    ficha: FichaFamilia,
    mensagem: MensagemRecebida,
    responder: Responder,
  ): Promise<ResultadoDoAtendimento> {
    const fichaId = ficha.id;
    // História longa antes da resposta: fica guardada, sem ser lida; a pergunta se repete.
    const retida = this.reter(ficha, mensagem);
    if (retida) await this.repositorio.salvar(ficha);
    // Foto ou PDF sem aceite não é baixado: cai na repetição da pergunta.
    const texto =
      mensagem.tipo === 'texto'
        ? mensagem.texto
        : mensagem.tipo === 'audio' && !retida
          ? await this.ouvirSemGuardar(mensagem.referenciaDoAudio, podeOuvir(ficha, mensagem))
          : '';

    if (PEDIDO_DE_EXCLUSAO.test(texto)) return this.registrarExclusao(ficha, responder);
    if (PEDIDOS_DE_AJUDA.test(texto)) {
      // Só o fato do pedido vai para a linha do tempo, nunca o que foi dito antes do aceite.
      ficha.registrarMensagemRecebida(
        { texto: PEDIU_AJUDA_SEM_ACEITE, formato: 'texto', encaminhada: true },
        this.relogio.agora(),
      );
      await this.repositorio.salvar(ficha);
      if (!ficha.botPausado(this.relogio.agora())) await responder(ficha, CHAMAR_PESSOA);
      return { acao: 'encaminhado-para-humano', fichaId, texto };
    }
    // SIM ou NÃO só valem se a pergunta já foi feita a este número.
    if (ficha.consentimentoPedidoEm && ACEITE.test(texto)) {
      this.responderConsentimento(ficha, true);
      if (mensagem.nomePerfil && ficha.nomeResponsavel === NOME_PROVISORIO) {
        ficha.identificar(mensagem.nomePerfil);
      }
      await this.repositorio.salvar(ficha);
      const guardado = await this.lerRetidos(fichaId);
      const atual = (await this.repositorio.buscarPorId(fichaId)) ?? ficha;
      const aviso = guardado
        ? `${guardado === 'lido' ? ANOTEI_O_QUE_CONTOU : NAO_LI_O_DE_ANTES} `
        : '';
      if (!(await this.tecnicoAssumiu(atual))) {
        await responder(
          atual,
          'Obrigado! Um técnico da sua região vai confirmar seus dados. ' +
            aviso +
            textoDoProximoPasso(atual),
        );
      }
      return { acao: 'consentimento-registrado', fichaId };
    }
    if (ficha.consentimentoPedidoEm && RECUSA.test(texto)) {
      this.responderConsentimento(ficha, false);
      await this.repositorio.salvar(ficha);
      await responder(ficha, ORIENTACAO_SEM_CONSENTIMENTO);
      return { acao: 'consentimento-recusado', fichaId };
    }
    // Com o técnico conversando, o bot não insiste na pergunta (#124).
    if (ficha.botPausado(this.relogio.agora()))
      return { acao: 'aguardando-consentimento', fichaId };
    if (ficha.consentimento) {
      await responder(ficha, ORIENTACAO_SEM_CONSENTIMENTO);
    } else {
      await this.pedirConsentimento(ficha, responder);
    }
    return { acao: 'aguardando-consentimento', fichaId };
  }

  /**
   * Guarda, sem ler, a mensagem que parece contar a história: texto longo, ou áudio longo demais
   * para ser um SIM ou NÃO. Pedido de apagar dados não é guardado.
   */
  private reter(ficha: FichaFamilia, mensagem: MensagemRecebida): boolean {
    if (ficha.consentimento || !pareceHistoria(mensagem)) return false;
    ficha.reterRelato(
      mensagem.tipo === 'texto'
        ? { tipo: 'texto', conteudo: mensagem.texto }
        : { tipo: 'audio', conteudo: mensagem.referenciaDoAudio },
      this.relogio.agora(),
    );
    return true;
  }

  /**
   * Com o aceite, o que estava guardado é transcrito, entra na linha do tempo e vira rascunho.
   * `undefined` se não havia nada; `ilegivel` se nada pôde ser entendido.
   */
  private async lerRetidos(fichaId: string): Promise<'lido' | 'ilegivel' | undefined> {
    const antes = await this.repositorio.buscarPorId(fichaId);
    if (!antes?.relatosRetidos.length) return undefined;
    const limite = limiteDaRetencao(this.relogio.agora());
    const lidos: { texto: string; mensagem: MensagemRecebida; transcricao: Transcricao | null }[] =
      [];
    // Aparece na fila antes de a transcrição, que demora, começar (#125).
    if (antes.relatosRetidos.some((r) => r.em >= limite)) {
      antes.receberHistoria(this.relogio.agora());
      await this.repositorio.salvar(antes);
    }
    for (const retido of antes.relatosRetidos.filter((r) => r.em >= limite)) {
      const telefone = antes.telefone.valor;
      if (retido.tipo === 'texto') {
        const mensagem = { tipo: 'texto' as const, telefone, texto: retido.conteudo };
        lidos.push({ texto: retido.conteudo, mensagem, transcricao: null });
        continue;
      }
      const referencia = await this.baixar(retido.conteudo);
      const transcricao = await this.tentarTranscrever(referencia);
      if (!transcricao) continue;
      const mensagem = { tipo: 'audio' as const, telefone, referenciaDoAudio: referencia };
      // O número do CPF não fica na transcrição guardada.
      const texto = Cpf.mascararEmTexto(transcricao.texto);
      lidos.push({ texto, mensagem, transcricao: { ...transcricao, texto } });
    }

    // Transcrever demora: relê antes de gravar.
    const ficha = (await this.repositorio.buscarPorId(fichaId)) ?? antes;
    for (const { texto, mensagem } of lidos) {
      ficha.registrarMensagemRecebida(
        {
          texto,
          formato: mensagem.tipo === 'audio' ? 'transcricao' : 'texto',
          encaminhada: PEDIDOS_DE_AJUDA.test(texto),
        },
        this.relogio.agora(),
      );
    }
    ficha.descartarRelatosRetidos(this.relogio.agora());
    await this.repositorio.salvar(ficha);

    for (const { texto, mensagem, transcricao } of lidos) {
      await this.guardar(fichaId, mensagem, transcricao);
      const referencia = mensagem.tipo === 'audio' ? mensagem.referenciaDoAudio : undefined;
      await this.registrarRelato(fichaId, texto, mensagem.tipo as 'audio' | 'texto', referencia);
    }
    return lidos.length ? 'lido' : 'ilegivel';
  }

  /**
   * O técnico escreveu enquanto o bot lia a mensagem (#124 e #125): a resposta não sai, e a pergunta
   * que o bot ia fazer deixa de valer.
   */
  private async tecnicoAssumiu(ficha: FichaFamilia): Promise<boolean> {
    if (!ficha.botPausado(this.relogio.agora())) return false;
    if (ficha.devolutivaPendente.length) {
      ficha.encerrarDevolutiva(this.relogio.agora());
      await this.repositorio.salvar(ficha);
    }
    return true;
  }

  /** Bot pausado (#124): a mensagem fica na ficha, em destaque, sem resposta e sem extração. */
  private async guardarParaOTecnico(
    ficha: FichaFamilia,
    mensagem: Extract<MensagemRecebida, { tipo: 'texto' | 'audio' }>,
    texto: string,
    transcricao: Transcricao | null,
  ): Promise<ResultadoDoAtendimento> {
    ficha.registrarMensagemRecebida(
      {
        texto,
        formato: mensagem.tipo === 'audio' ? 'transcricao' : 'texto',
        encaminhada: true,
        ...(mensagem.id ? { idExterno: mensagem.id } : {}),
      },
      this.relogio.agora(),
    );
    await this.repositorio.salvar(ficha);
    await this.guardar(
      ficha.id,
      mensagem,
      transcricao && { ...transcricao, texto: Cpf.mascararEmTexto(transcricao.texto) },
    );
    return {
      acao: 'encaminhado-para-humano',
      fichaId: ficha.id,
      texto: Cpf.mascararEmTexto(texto),
    };
  }

  private async guardarArquivoParaOTecnico(
    ficha: FichaFamilia,
    mensagem: Extract<MensagemRecebida, { tipo: 'arquivo' }>,
  ): Promise<ResultadoDoAtendimento> {
    let texto = '[arquivo recebido]';
    try {
      const recebido = await this.midia.baixarArquivo(mensagem.referencia);
      if ('recusado' in recebido) texto = '[arquivo não aceito]';
      else ficha.guardarArquivoSemTipo(recebido.referencia, this.relogio.agora());
    } catch {
      texto = '[arquivo não recebido]';
    }
    ficha.registrarMensagemRecebida(
      {
        texto,
        formato: 'texto',
        encaminhada: true,
        ...(mensagem.id ? { idExterno: mensagem.id } : {}),
      },
      this.relogio.agora(),
    );
    await this.repositorio.salvar(ficha);
    return { acao: 'encaminhado-para-humano', fichaId: ficha.id, texto };
  }

  private async receberArquivo(
    ficha: FichaFamilia,
    idDaMensagem: string,
    responder: Responder,
  ): Promise<ResultadoDoAtendimento> {
    if (ficha.devolutivaPendente.length) {
      ficha.encerrarDevolutiva(this.relogio.agora());
      await this.repositorio.salvar(ficha);
    }
    const recusar = async (aviso: string): Promise<ResultadoDoAtendimento> => {
      await responder(ficha, aviso);
      return { acao: 'arquivo-recusado', fichaId: ficha.id };
    };
    let referencia: string;
    try {
      const recebido = await this.midia.baixarArquivo(idDaMensagem);
      if ('recusado' in recebido) {
        return recusar(
          recebido.recusado === 'grande-demais' ? ARQUIVO_GRANDE_DEMAIS : FORMATO_NAO_ACEITO,
        );
      }
      referencia = recebido.referencia;
    } catch {
      return recusar(ARQUIVO_NAO_RECEBIDO);
    }
    const tipo = await this.leitor.identificar(referencia).catch(() => undefined);
    if (tipo && tipo !== 'consulta-embargo' && ficha.checklist.ativos.some((i) => i.id === tipo)) {
      const primeiro = !temArquivo(ficha, tipo);
      ficha.anexarDocumento(tipo, referencia, this.relogio.agora());
      return this.confirmarRecebimento(ficha, tipo, primeiro, responder);
    }

    ficha.guardarArquivoSemTipo(referencia, this.relogio.agora());
    const itens = ficha.checklist.ativos.filter((i) => i.id !== 'consulta-embargo');
    const ids = ficha.opcoesDosArquivos ?? itens.map((i) => i.id);
    ficha.registrarOpcoesDosArquivos(ids);
    const opcoes = ids.flatMap((id, indice) => {
      const item = itens.find((i) => i.id === id);
      return item ? [{ numero: indice + 1, nome: item.nomeSimples }] : [];
    });
    await this.repositorio.salvar(ficha);
    await responder(ficha, textoParaClassificarArquivo(opcoes));
    return { acao: 'documento-a-identificar', fichaId: ficha.id };
  }

  private async confirmarRecebimento(
    ficha: FichaFamilia,
    tipo: string,
    primeiro: boolean,
    responder: Responder,
  ): Promise<ResultadoDoAtendimento> {
    await this.repositorio.salvar(ficha);
    const outroLado = tipo === 'identidade' && primeiro ? ` ${CONVITE_AO_OUTRO_LADO}` : '';
    await responder(
      ficha,
      textoDeArquivoRecebido(ficha.checklist.item(tipo)!.nomeSimples, outroLado, ficha),
    );
    return { acao: 'documento-recebido', fichaId: ficha.id };
  }

  /** Se o download falhar, segue com o id: a transcrição falha e o agricultor é avisado. */
  private async baixar(idDaMensagem: string): Promise<string> {
    try {
      return await this.midia.baixarAudio(idDaMensagem);
    } catch {
      return idDaMensagem;
    }
  }

  private async ouvirSemGuardar(referencia: string, ouvir: boolean): Promise<string> {
    try {
      if (!ouvir) return '';
      const t = await this.tentarTranscrever(referencia);
      return t && t.confianca >= CONFIANCA_MINIMA_PARA_CONSENTIMENTO ? t.texto : '';
    } finally {
      await this.descarte.descartar(referencia);
    }
  }

  /** Só marca como pedido depois que o envio deu certo. */
  private async pedirConsentimento(
    ficha: FichaFamilia,
    responder: Responder,
  ): Promise<string | undefined> {
    const falha = await responder(ficha, PEDIDO_DE_CONSENTIMENTO);
    if (falha) return falha;
    const atual = (await this.repositorio.buscarPorId(ficha.id)) ?? ficha;
    atual.marcarConsentimentoPedido(this.relogio.agora());
    await this.repositorio.salvar(atual);
    return undefined;
  }

  private responderConsentimento(ficha: FichaFamilia, aceito: boolean): void {
    ficha.registrarConsentimento({
      aceito,
      em: this.relogio.agora(),
      versao: VERSAO_DO_CONSENTIMENTO,
      canal: 'whatsapp',
    });
  }

  private async registrarExclusao(
    ficha: FichaFamilia,
    responder: Responder,
  ): Promise<ResultadoDoAtendimento> {
    ficha.pedirExclusaoDosDados(this.relogio.agora());
    await this.repositorio.salvar(ficha);
    await responder(ficha, PEDIDO_DE_EXCLUSAO_ANOTADO);
    return { acao: 'exclusao-solicitada', fichaId: ficha.id };
  }

  /**
   * O `responder` deste atendimento. Com caixa de saída e `id` na mensagem, cada resposta ganha uma
   * chave estável (`<id>:resposta:<n>`, n pela ordem): refazer o atendimento depois de uma falha
   * não duplica nem perde resposta. Devolve o motivo se o envio falhar.
   */
  private criarResponder(mensagem: MensagemRecebida): Responder {
    let n = 0;
    return (ficha, texto) => {
      n += 1;
      if (this.respostas && mensagem.id) {
        return this.respostas
          .enviar({
            chave: `${mensagem.id}:resposta:${n}`,
            fichaId: ficha.id,
            telefone: ficha.telefone.valor,
            texto,
          })
          .then((r) => (r.enviada ? undefined : r.motivo));
      }
      return this.enviarDireto(ficha, texto);
    };
  }

  /** Envia e registra a resposta na linha do tempo; devolve o motivo se o envio falhar. */
  private async enviarDireto(ficha: FichaFamilia, resposta: string): Promise<string | undefined> {
    try {
      await this.mensageiro.enviarTexto(ficha.telefone.valor, resposta);
    } catch (erro) {
      return erro instanceof Error ? erro.message : 'falha no envio';
    }
    const atual = (await this.repositorio.buscarPorId(ficha.id)) ?? ficha;
    atual.registrarMensagemAutomatica(resposta, this.relogio.agora());
    await this.repositorio.salvar(atual);
    return undefined;
  }

  /** Falha do serviço não derruba o atendimento; quem registra o erro é o adaptador. */
  private async tentarTranscrever(referencia: string): Promise<Transcricao | null> {
    try {
      const transcricao = await this.transcritor.transcrever(referencia);
      return transcricao.texto.trim() ? transcricao : null;
    } catch {
      return null;
    }
  }

  private async guardar(
    fichaId: string,
    mensagem: MensagemRecebida,
    transcricao: Transcricao | null,
  ): Promise<void> {
    if (mensagem.tipo !== 'audio' || !transcricao) return;
    await this.transcricoes.salvar({
      fichaId,
      referenciaDoAudio: mensagem.referenciaDoAudio,
      texto: transcricao.texto,
      confianca: transcricao.confianca,
      em: this.relogio.agora(),
    });
  }

  private async registrarRelato(
    fichaId: string,
    texto: string,
    tipo: 'audio' | 'texto',
    referenciaDoAudio?: string,
    perguntado?: NomeDoCampo,
  ): Promise<ResultadoDoRelato> {
    const resultado = await this.relato.executar({
      fichaId,
      ...(perguntado ? { perguntado } : {}),
      texto,
      origem: tipo,
      ...(referenciaDoAudio ? { referenciaDoAudio } : {}),
    });
    await this.validarSemDerrubar(fichaId);
    return resultado;
  }

  private async validarSemDerrubar(fichaId: string): Promise<void> {
    // A validação nunca derruba o atendimento: sem ela a ficha só fica em coleta até a próxima mensagem.
    try {
      await this.validar?.executar(fichaId);
    } catch {
      // ignorado de propósito
    }
    // Logo depois da validação, o lead vai para a instituição certa (#27). Também nunca derruba.
    try {
      await this.rotear?.executar(fichaId);
    } catch {
      // ignorado de propósito
    }
  }

  /** Guarda o código do QR de convite que veio no texto (#27). Devolve se a ficha mudou. */
  private anotarConvite(ficha: FichaFamilia, mensagem: MensagemRecebida): boolean {
    const codigo = mensagem.tipo === 'texto' ? codigoDeConviteNaFala(mensagem.texto) : undefined;
    return !!codigo && ficha.registrarConvite(codigo, this.relogio.agora());
  }

  /**
   * Localização do WhatsApp (#27): a coordenada fica só na ficha; o município deduzido dela preenche a
   * ficha que ainda não tem um. Na linha do tempo entra só o município, nunca a coordenada. Com o
   * técnico conversando, nada é respondido.
   */
  private async receberLocalizacao(
    ficha: FichaFamilia,
    mensagem: Extract<MensagemRecebida, { tipo: 'localizacao' }>,
    responder: Responder,
  ): Promise<ResultadoDoAtendimento> {
    const municipio = await this.localizador
      .municipioEm(mensagem.latitude, mensagem.longitude)
      .catch(() => undefined);
    // Achar o município demora: relê a ficha antes de gravar.
    const atual = (await this.repositorio.buscarPorId(ficha.id)) ?? ficha;
    const pausado = atual.botPausado(this.relogio.agora());
    try {
      atual.registrarLocalizacao(mensagem.latitude, mensagem.longitude, this.relogio.agora());
    } catch (erro) {
      if (erro instanceof ErroDeDominio) return { acao: 'ignorada', motivo: erro.codigo };
      throw erro;
    }
    // O primeiro município que chega vale: a resposta só confirma o que ficou na ficha.
    const anotado =
      municipio &&
      (atual.informarMunicipio(municipio, 'localizacao', this.relogio.agora()) ||
        atual.municipio === municipio)
        ? municipio
        : undefined;
    atual.registrarMensagemRecebida(
      {
        texto: municipio
          ? `[localização enviada: ${municipio}, aproximado]`
          : '[localização enviada]',
        formato: 'texto',
        encaminhada: pausado,
        ...(mensagem.id ? { idExterno: mensagem.id } : {}),
      },
      this.relogio.agora(),
    );
    await this.repositorio.salvar(atual);
    if (pausado) return { acao: 'encaminhado-para-humano', fichaId: atual.id, texto: '' };
    await this.validarSemDerrubar(atual.id);
    const depois = (await this.repositorio.buscarPorId(atual.id)) ?? atual;
    const falha = await responder(
      depois,
      `${textoDaLocalizacaoRecebida(anotado)} ${textoDoProximoPasso(depois)}`,
    );
    return falha
      ? { acao: 'recebida-sem-resposta', fichaId: atual.id, motivo: falha }
      : { acao: 'localizacao-recebida', fichaId: atual.id };
  }
}
