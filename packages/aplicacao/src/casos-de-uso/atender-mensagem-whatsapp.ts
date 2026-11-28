import { ErroDeDominio, FichaFamilia, Telefone } from '@produdoc/dominio';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Mensageiro } from '../portas/mensageiro';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import type { Transcritor } from '../portas/transcritor';
import { textoDoProximoPasso } from './textos';

export type MensagemRecebida =
  | { tipo: 'texto'; telefone: string; nomePerfil?: string; texto: string }
  | { tipo: 'audio'; telefone: string; nomePerfil?: string; referenciaDoAudio: string };

export type ResultadoDoAtendimento =
  | { acao: 'ficha-criada'; fichaId: string }
  | { acao: 'proximo-passo-enviado'; fichaId: string }
  | { acao: 'encaminhado-para-humano'; fichaId: string; texto: string }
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

    const texto =
      mensagem.tipo === 'audio'
        ? await this.transcritor.transcrever(mensagem.referenciaDoAudio)
        : mensagem.texto;

    const formato = mensagem.tipo === 'audio' ? 'transcricao' : 'texto';
    const encaminhada = PEDIDOS_DE_AJUDA.test(texto);
    const agora = () => this.relogio.agora();
    // Cada mensagem recebida e cada resposta do bot entram na linha do tempo da ficha (#21).
    // A recebida é salva antes de responder: se o envio falhar, a mensagem não se perde.
    const responder = async (ficha: FichaFamilia, resposta: string) => {
      await this.mensageiro.enviarTexto(telefone, resposta);
      ficha.registrarMensagemAutomatica(resposta, agora());
      await this.repositorio.salvar(ficha);
    };

    const existente = await this.repositorio.buscarPorTelefone(telefone);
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
      ficha.registrarMensagemRecebida({ texto, formato, encaminhada: false }, agora());
      await this.repositorio.salvar(ficha);
      await responder(
        ficha,
        'Olá! Aqui a gente ajuda você a juntar os documentos para o crédito, um passo de cada vez. ' +
          'Um técnico da sua região vai confirmar seus dados. ' +
          textoDoProximoPasso(ficha),
      );
      return { acao: 'ficha-criada', fichaId: ficha.id };
    }

    existente.registrarMensagemRecebida({ texto, formato, encaminhada }, agora());
    await this.repositorio.salvar(existente);
    if (encaminhada) {
      await responder(existente, 'Certo. Vou chamar uma pessoa para falar com você por aqui.');
      return { acao: 'encaminhado-para-humano', fichaId: existente.id, texto };
    }

    await responder(existente, textoDoProximoPasso(existente));
    return { acao: 'proximo-passo-enviado', fichaId: existente.id };
  }
}
