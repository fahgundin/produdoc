import { ErroDeDominio, FichaFamilia, Telefone, type TipoDeDocumento } from '@produdoc/dominio';
import { SEM_LEITOR, type LeitorDeDocumento } from '../portas/leitor-de-documento';
import { SEM_DOWNLOAD, type ArmazemDeMidia } from '../portas/armazem-de-midia';
import type { DescarteDeAudio } from '../portas/descarte-de-audio';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Mensageiro } from '../portas/mensageiro';
import type { RegistroDeTranscricoes } from '../portas/registro-de-transcricoes';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import type { Transcricao, Transcritor } from '../portas/transcritor';
import type { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';
import {
  ARQUIVO_GRANDE_DEMAIS,
  ARQUIVO_NAO_RECEBIDO,
  FORMATO_NAO_ACEITO,
  NOME_SIMPLES,
  PERGUNTA_QUAL_DOCUMENTO,
  TIPOS_POR_NUMERO,
  ORIENTACAO_SEM_CONSENTIMENTO,
  PEDIDO_DE_CONSENTIMENTO,
  PEDIDO_DE_EXCLUSAO_ANOTADO,
  PEDIDO_PARA_REPETIR,
  VERSAO_DO_CONSENTIMENTO,
  textoDoProximoPasso,
} from './textos';

export type MensagemRecebida =
  | { tipo: 'texto'; telefone: string; nomePerfil?: string; texto: string }
  | {
      tipo: 'audio';
      telefone: string;
      nomePerfil?: string;
      referenciaDoAudio: string;
      /** Informada pelo WhatsApp; ausente para arquivos postos à mão. */
      duracaoSegundos?: number;
    }
  /** Foto ou PDF; `referencia` é o id da mensagem, ainda não baixada. */
  | { tipo: 'arquivo'; telefone: string; nomePerfil?: string; referencia: string };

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
  | { acao: 'encaminhado-para-humano'; fichaId: string; texto: string }
  | { acao: 'ignorada'; motivo: string };

const PEDIDOS_DE_AJUDA = /\b(ajuda|socorro|n[aã]o entendi|falar com algu[eé]m|medo)\b/i;
// Estritos de propósito: só uma resposta inequívoca vale como consentimento.
const ACEITE = /^\s*(sim|aceito)([\s,.!]+(sim|eu aceito|aceito))*[\s.!]*$/i;
const RECUSA = /^\s*n[aã]o([\s,.!]+(n[aã]o( aceito)?|aceito))*[\s.!]*$/i;
/** Antes do aceite só se ouve áudio curto: o bastante para um sim ou um não. */
const SEGUNDOS_MAXIMOS_ANTES_DO_ACEITE = 10;
/** Abaixo disso, o que se ouviu antes do aceite é ignorado e a pergunta se repete. */
const CONFIANCA_MINIMA_PARA_CONSENTIMENTO = 0.5;
const PEDIDO_DE_EXCLUSAO = /(apag|exclu)\S*.*\bdados\b/i;
const CHAMAR_PESSOA = 'Certo. Vou chamar uma pessoa para falar com você por aqui.';
const NOME_PROVISORIO = 'Agricultor(a)';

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

/**
 * Atende uma mensagem que chegou pelo WhatsApp.
 * - Número desconhecido: cria ficha rascunho só com o telefone e pede o consentimento.
 * - Sem aceite: não guarda nem extrai nada. Só o áudio curto de quem ainda não respondeu é
 *   transcrito, para entender a resposta, e a cópia local é descartada em seguida.
 * - "Apagar meus dados": revoga o aceite e registra o pedido para o intermediário.
 * - Áudio que não deu para transcrever: pede para repetir ou escrever.
 * - Pedido de ajuda: encaminha para uma pessoa (o bot resolve o simples e passa o resto adiante).
 * - Demais casos: o que o agricultor contou vira rascunho nos dados cadastrais (RegistrarRelato...) e
 *   a resposta é o próximo passo, um por vez. A devolutiva do que foi entendido é de outra issue.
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
    private readonly midia: ArmazemDeMidia = SEM_DOWNLOAD,
    private readonly leitor: LeitorDeDocumento = SEM_LEITOR,
  ) {}

  async executar(mensagem: MensagemRecebida): Promise<ResultadoDoAtendimento> {
    let telefone: string;
    try {
      telefone = Telefone.criar(mensagem.telefone).valor;
    } catch (erro) {
      if (erro instanceof ErroDeDominio) return { acao: 'ignorada', motivo: erro.codigo };
      throw erro;
    }

    const existente = await this.repositorio.buscarPorTelefone(telefone);
    if (!existente) {
      const ficha = FichaFamilia.criar({
        id: this.ids.novo(),
        nomeResponsavel: NOME_PROVISORIO,
        telefone,
        municipio: '',
        uf: 'MT',
        origem: 'whatsapp',
        agora: this.relogio.agora(),
      });
      await this.repositorio.salvar(ficha);
      if (mensagem.tipo === 'audio') await this.descarte.descartar(mensagem.referenciaDoAudio);
      await this.pedirConsentimento(ficha);
      return { acao: 'ficha-criada', fichaId: ficha.id };
    }

    // Só se baixa o que pode ser ouvido; número novo não chega aqui.
    if (mensagem.tipo === 'audio' && (existente.consentiu || podeOuvir(existente, mensagem))) {
      mensagem = { ...mensagem, referenciaDoAudio: await this.baixar(mensagem.referenciaDoAudio) };
    }

    if (!existente.consentiu) return this.atenderSemConsentimento(existente, mensagem);

    if (mensagem.tipo === 'arquivo') return this.receberArquivo(existente, mensagem.referencia);

    const transcricao =
      mensagem.tipo === 'audio' ? await this.tentarTranscrever(mensagem.referenciaDoAudio) : null;
    const naoEntendido = mensagem.tipo === 'audio' && !transcricao;
    const texto = mensagem.tipo === 'texto' ? mensagem.texto : (transcricao?.texto ?? '');

    if (naoEntendido) {
      await this.mensageiro.enviarTexto(telefone, PEDIDO_PARA_REPETIR);
      return { acao: 'audio-nao-entendido', fichaId: existente.id };
    }
    if (PEDIDO_DE_EXCLUSAO.test(texto)) return this.registrarExclusao(existente);
    const escolhido = TIPOS_POR_NUMERO[Number(/^\s*([1-9])[\s.)]*$/.exec(texto)?.[1]) - 1];
    if (existente.arquivoSemTipo && escolhido) {
      return this.anexar(existente, escolhido, existente.arquivoSemTipo);
    }
    await this.guardar(existente.id, mensagem, transcricao);

    if (PEDIDOS_DE_AJUDA.test(texto)) {
      await this.mensageiro.enviarTexto(telefone, CHAMAR_PESSOA);
      return { acao: 'encaminhado-para-humano', fichaId: existente.id, texto };
    }

    await this.registrarRelato(existente.id, texto, mensagem.tipo);
    const atual = (await this.repositorio.buscarPorId(existente.id)) ?? existente;
    await this.mensageiro.enviarTexto(telefone, textoDoProximoPasso(atual));
    return { acao: 'proximo-passo-enviado', fichaId: existente.id };
  }

  private async atenderSemConsentimento(
    ficha: FichaFamilia,
    mensagem: MensagemRecebida,
  ): Promise<ResultadoDoAtendimento> {
    const telefone = ficha.telefone.valor;
    const fichaId = ficha.id;
    // Foto ou PDF sem aceite não é baixado: cai na repetição da pergunta.
    const texto =
      mensagem.tipo === 'texto'
        ? mensagem.texto
        : mensagem.tipo === 'audio'
          ? await this.ouvirSemGuardar(mensagem.referenciaDoAudio, podeOuvir(ficha, mensagem))
          : '';

    if (PEDIDO_DE_EXCLUSAO.test(texto)) return this.registrarExclusao(ficha);
    if (PEDIDOS_DE_AJUDA.test(texto)) {
      await this.mensageiro.enviarTexto(telefone, CHAMAR_PESSOA);
      return { acao: 'encaminhado-para-humano', fichaId, texto };
    }
    // SIM ou NÃO só valem se a pergunta já foi feita a este número.
    if (ficha.consentimentoPedidoEm && ACEITE.test(texto)) {
      this.responderConsentimento(ficha, true);
      if (mensagem.nomePerfil && ficha.nomeResponsavel === NOME_PROVISORIO) {
        ficha.identificar(mensagem.nomePerfil);
      }
      await this.repositorio.salvar(ficha);
      await this.mensageiro.enviarTexto(
        telefone,
        'Obrigado! Um técnico da sua região vai confirmar seus dados. ' +
          textoDoProximoPasso(ficha),
      );
      return { acao: 'consentimento-registrado', fichaId };
    }
    if (ficha.consentimentoPedidoEm && RECUSA.test(texto)) {
      this.responderConsentimento(ficha, false);
      await this.repositorio.salvar(ficha);
      await this.mensageiro.enviarTexto(telefone, ORIENTACAO_SEM_CONSENTIMENTO);
      return { acao: 'consentimento-recusado', fichaId };
    }
    if (ficha.consentimento) {
      await this.mensageiro.enviarTexto(telefone, ORIENTACAO_SEM_CONSENTIMENTO);
    } else {
      await this.pedirConsentimento(ficha);
    }
    return { acao: 'aguardando-consentimento', fichaId };
  }

  private async receberArquivo(
    ficha: FichaFamilia,
    idDaMensagem: string,
  ): Promise<ResultadoDoAtendimento> {
    const recusar = async (aviso: string): Promise<ResultadoDoAtendimento> => {
      await this.mensageiro.enviarTexto(ficha.telefone.valor, aviso);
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
    if (tipo && tipo !== 'consulta-embargo') return this.anexar(ficha, tipo, referencia);

    ficha.guardarArquivoSemTipo(referencia, this.relogio.agora());
    await this.repositorio.salvar(ficha);
    await this.mensageiro.enviarTexto(ficha.telefone.valor, PERGUNTA_QUAL_DOCUMENTO);
    return { acao: 'documento-a-identificar', fichaId: ficha.id };
  }

  private async anexar(
    ficha: FichaFamilia,
    tipo: TipoDeDocumento,
    referencia: string,
  ): Promise<ResultadoDoAtendimento> {
    ficha.anexarDocumento(tipo, referencia, this.relogio.agora());
    await this.repositorio.salvar(ficha);
    await this.mensageiro.enviarTexto(
      ficha.telefone.valor,
      `Recebi ${NOME_SIMPLES[tipo]}. Um técnico vai conferir. ${textoDoProximoPasso(ficha)}`,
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
  private async pedirConsentimento(ficha: FichaFamilia): Promise<void> {
    await this.mensageiro.enviarTexto(ficha.telefone.valor, PEDIDO_DE_CONSENTIMENTO);
    ficha.marcarConsentimentoPedido(this.relogio.agora());
    await this.repositorio.salvar(ficha);
  }

  private responderConsentimento(ficha: FichaFamilia, aceito: boolean): void {
    ficha.registrarConsentimento({
      aceito,
      em: this.relogio.agora(),
      versao: VERSAO_DO_CONSENTIMENTO,
      canal: 'whatsapp',
    });
  }

  private async registrarExclusao(ficha: FichaFamilia): Promise<ResultadoDoAtendimento> {
    ficha.pedirExclusaoDosDados(this.relogio.agora());
    await this.repositorio.salvar(ficha);
    await this.mensageiro.enviarTexto(ficha.telefone.valor, PEDIDO_DE_EXCLUSAO_ANOTADO);
    return { acao: 'exclusao-solicitada', fichaId: ficha.id };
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

  private async registrarRelato(fichaId: string, texto: string, tipo: 'audio' | 'texto') {
    await this.relato.executar({ fichaId, texto, origem: tipo });
  }
}
