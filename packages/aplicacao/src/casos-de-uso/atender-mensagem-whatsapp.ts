import { ErroDeDominio, FichaFamilia, Telefone } from '@produdoc/dominio';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Mensageiro } from '../portas/mensageiro';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import type { Transcritor } from '../portas/transcritor';
import { textoDoProximoPasso } from './textos';

/** `id`: identificador da mensagem no WhatsApp; a Meta repete a entrega quando não recebe 200. */
export type MensagemRecebida =
  | { tipo: 'texto'; id?: string; telefone: string; nomePerfil?: string; texto: string }
  | {
      tipo: 'audio';
      id?: string;
      telefone: string;
      nomePerfil?: string;
      referenciaDoAudio: string;
    };

export type ResultadoDoAtendimento =
  | { acao: 'ficha-criada'; fichaId: string }
  | { acao: 'proximo-passo-enviado'; fichaId: string }
  | { acao: 'encaminhado-para-humano'; fichaId: string; texto: string }
  /** A mensagem foi registrada, mas a resposta do bot não saiu (`motivo` é o erro do envio, sem o texto). */
  | { acao: 'recebida-sem-resposta'; fichaId: string; motivo: string }
  | { acao: 'ignorada'; motivo: string };

const PEDIDOS_DE_AJUDA = /\b(ajuda|socorro|n[aã]o entendi|falar com algu[eé]m|medo)\b/i;

/**
 * Atende uma mensagem que chegou pelo WhatsApp.
 * - Número desconhecido: cria ficha rascunho (origem whatsapp) e dá boas-vindas.
 * - Pedido de ajuda: encaminha para uma pessoa (o bot resolve o simples e passa o resto adiante).
 * - Demais casos: responde com o próximo passo, um por vez.
 */
export class AtenderMensagemWhatsApp {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly mensageiro: Mensageiro,
    private readonly transcritor: Transcritor,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
  ) {}

  async executar(mensagem: MensagemRecebida): Promise<ResultadoDoAtendimento> {
    let telefone: string;
    try {
      telefone = Telefone.criar(mensagem.telefone).valor;
    } catch (erro) {
      if (erro instanceof ErroDeDominio) return { acao: 'ignorada', motivo: erro.codigo };
      throw erro;
    }

    // Entrega repetida da Meta: já está na linha do tempo, não registra nem responde de novo.
    const primeira = await this.repositorio.buscarPorTelefone(telefone);
    if (mensagem.id && primeira?.jaRegistrouMensagem(mensagem.id)) {
      return { acao: 'ignorada', motivo: 'MENSAGEM_JA_PROCESSADA' };
    }

    const texto =
      mensagem.tipo === 'audio'
        ? await this.transcritor.transcrever(mensagem.referenciaDoAudio)
        : mensagem.texto;
    // A transcrição é uma chamada de rede: relê a ficha para não gravar por cima de quem escreveu nesse tempo.
    const existente =
      mensagem.tipo === 'audio' ? await this.repositorio.buscarPorTelefone(telefone) : primeira;

    const formato = mensagem.tipo === 'audio' ? 'transcricao' : 'texto';
    const encaminhada = PEDIDOS_DE_AJUDA.test(texto);
    const agora = () => this.relogio.agora();
    const idExterno = mensagem.id ? { idExterno: mensagem.id } : {};
    // Cada mensagem recebida e cada resposta do bot entram na linha do tempo da ficha (#21).
    // A recebida é salva antes de responder: se o envio falhar, a mensagem não se perde, e o webhook
    // responde 200 mesmo assim (devolve o motivo da falha, sem o conteúdo, para o log).
    // Depois do envio a ficha é relida: o painel pode ter gravado durante a chamada de rede.
    const responder = async (
      ficha: FichaFamilia,
      resposta: string,
    ): Promise<string | undefined> => {
      try {
        await this.mensageiro.enviarTexto(telefone, resposta);
      } catch (erro) {
        return erro instanceof Error ? erro.message : 'falha no envio';
      }
      const atual = (await this.repositorio.buscarPorId(ficha.id)) ?? ficha;
      atual.registrarMensagemAutomatica(resposta, agora());
      await this.repositorio.salvar(atual);
      return undefined;
    };

    if (!existente) {
      const ficha = FichaFamilia.criar({
        id: this.ids.novo(),
        nomeResponsavel: mensagem.nomePerfil?.trim() || 'Agricultor(a)',
        telefone,
        municipio: '',
        uf: 'MT',
        origem: 'whatsapp',
        agora: agora(),
      });
      // Na primeira conversa só há boas-vindas: o pedido de ajuda só vira tarefa de uma pessoa depois.
      ficha.registrarMensagemRecebida(
        { texto, formato, encaminhada: false, ...idExterno },
        agora(),
      );
      await this.repositorio.salvar(ficha);
      const falha = await responder(
        ficha,
        'Olá! Aqui a gente ajuda você a juntar os documentos para o crédito, um passo de cada vez. ' +
          'Um técnico da sua região vai confirmar seus dados. ' +
          textoDoProximoPasso(ficha),
      );
      return falha
        ? { acao: 'recebida-sem-resposta', fichaId: ficha.id, motivo: falha }
        : { acao: 'ficha-criada', fichaId: ficha.id };
    }

    existente.registrarMensagemRecebida({ texto, formato, encaminhada, ...idExterno }, agora());
    await this.repositorio.salvar(existente);
    const falha = await responder(
      existente,
      encaminhada
        ? 'Certo. Vou chamar uma pessoa para falar com você por aqui.'
        : textoDoProximoPasso(existente),
    );
    if (falha) return { acao: 'recebida-sem-resposta', fichaId: existente.id, motivo: falha };
    return encaminhada
      ? { acao: 'encaminhado-para-humano', fichaId: existente.id, texto }
      : { acao: 'proximo-passo-enviado', fichaId: existente.id };
  }
}
