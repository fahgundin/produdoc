import type { FichaFamilia } from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import type { Mensageiro } from '../portas/mensageiro';
import type { Relogio } from '../portas/relogio';

export interface EntradaResponderAoAgricultor {
  ator: Ator;
  fichaId: string;
  texto: string;
}

/**
 * O intermediário responde ao agricultor pelo painel, pelo mesmo número do WhatsApp (porta `Mensageiro`).
 * A resposta entra na linha do tempo com o autor e encerra o destaque das mensagens encaminhadas.
 *
 * - Se o envio falhar, nada é registrado: a linha do tempo só mostra o que de fato saiu.
 * - Se o envio der certo e o salvamento falhar, a mensagem saiu mas não fica registrada
 *   (caixa de saída/outbox virá com a persistência real, #15).
 * - Depois do envio a ficha é relida e o evento é aplicado sobre a versão mais recente, para não apagar
 *   o que o webhook gravou durante a chamada de rede (bloqueio otimista de verdade também é do #15).
 */
export class ResponderAoAgricultor {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly mensageiro: Mensageiro,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaResponderAoAgricultor): Promise<FichaFamilia> {
    const { ator, fichaId } = entrada;
    const conferida = await this.acesso.abrir(ator, fichaId, 'alterou');
    // O domínio valida o texto antes de qualquer envio.
    const texto = conferida.responderAoAgricultor(
      entrada.texto,
      ator.usuarioId,
      this.relogio.agora(),
    );
    await this.mensageiro.enviarTexto(conferida.telefone.valor, texto);

    const atual = await this.acesso.recarregar(fichaId);
    atual.responderAoAgricultor(texto, ator.usuarioId, this.relogio.agora());
    await this.acesso.salvar(atual);
    return atual;
  }
}
