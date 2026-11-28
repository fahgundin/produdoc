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
 * Se o envio falhar, nada é registrado: a linha do tempo só mostra o que de fato saiu.
 */
export class ResponderAoAgricultor {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly mensageiro: Mensageiro,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaResponderAoAgricultor): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(entrada.ator, entrada.fichaId, 'alterou');
    // O domínio valida o texto antes de qualquer envio; a ficha só é salva depois que o envio der certo.
    const texto = ficha.responderAoAgricultor(
      entrada.texto,
      entrada.ator.usuarioId,
      this.relogio.agora(),
    );
    await this.mensageiro.enviarTexto(ficha.telefone.valor, texto);
    await this.acesso.salvar(ficha);
    return ficha;
  }
}
