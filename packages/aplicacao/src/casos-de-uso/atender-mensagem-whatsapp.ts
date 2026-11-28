import { ErroDeDominio, FichaFamilia, Telefone } from '@produdoc/dominio';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Mensageiro } from '../portas/mensageiro';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import type { Transcritor } from '../portas/transcritor';
import type { RegistrarRelatoDoAgricultor } from './registrar-relato-do-agricultor';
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
 * - Demais casos: o que o agricultor contou vira rascunho nos dados cadastrais (RegistrarRelato...) e
 *   a resposta é o próximo passo, um por vez. A devolutiva do que foi entendido é de outra issue.
 */
export class AtenderMensagemWhatsApp {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly mensageiro: Mensageiro,
    private readonly transcritor: Transcritor,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
    private readonly relato: RegistrarRelatoDoAgricultor,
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

    const existente = await this.repositorio.buscarPorTelefone(telefone);
    if (!existente) {
      const ficha = FichaFamilia.criar({
        id: this.ids.novo(),
        nomeResponsavel: mensagem.nomePerfil?.trim() || 'Agricultor(a)',
        telefone,
        municipio: '',
        uf: 'MT',
        origem: 'whatsapp',
        agora: this.relogio.agora(),
      });
      await this.repositorio.salvar(ficha);
      await this.registrarRelato(ficha.id, texto, mensagem.tipo);
      await this.mensageiro.enviarTexto(
        telefone,
        'Olá! Aqui a gente ajuda você a juntar os documentos para o crédito, um passo de cada vez. ' +
          'Um técnico da sua região vai confirmar seus dados. ' +
          textoDoProximoPasso(ficha),
      );
      return { acao: 'ficha-criada', fichaId: ficha.id };
    }

    if (PEDIDOS_DE_AJUDA.test(texto)) {
      await this.mensageiro.enviarTexto(
        telefone,
        'Certo. Vou chamar uma pessoa para falar com você por aqui.',
      );
      return { acao: 'encaminhado-para-humano', fichaId: existente.id, texto };
    }

    await this.registrarRelato(existente.id, texto, mensagem.tipo);
    const atual = (await this.repositorio.buscarPorId(existente.id)) ?? existente;
    await this.mensageiro.enviarTexto(telefone, textoDoProximoPasso(atual));
    return { acao: 'proximo-passo-enviado', fichaId: existente.id };
  }

  private async registrarRelato(fichaId: string, texto: string, tipo: 'audio' | 'texto') {
    await this.relato.executar({ fichaId, texto, origem: tipo });
  }
}
