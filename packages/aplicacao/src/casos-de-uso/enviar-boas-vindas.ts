import type { AcessoAFichas, Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { Mensageiro } from '../portas/mensageiro';
import type { Relogio } from '../portas/relogio';
import { textoDeBoasVindasDoPainel } from './textos';

export interface EntradaEnviarBoasVindas {
  ator: Ator;
  fichaId: string;
  /** O intermediário confirma que a família autorizou receber mensagens neste WhatsApp. */
  consentimentoConfirmado: boolean;
}

/**
 * Convida para o WhatsApp uma família cadastrada pelo painel.
 * Só envia com o consentimento confirmado por quem atende; sem ele, nada é enviado.
 * A ficha precisa ser visível ao ator (instituição dele) e o envio entra na trilha de acesso.
 */
export class EnviarBoasVindas {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly mensageiro: Mensageiro,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaEnviarBoasVindas): Promise<{ enviadaEm: Date }> {
    if (!entrada.consentimentoConfirmado) {
      throw new ErroDeAplicacao(
        'CONSENTIMENTO_NAO_CONFIRMADO',
        'Só é possível enviar mensagem se a família autorizou',
      );
    }
    const ficha = await this.acesso.abrir(entrada.ator, entrada.fichaId, 'alterou');
    await this.mensageiro.enviarTexto(ficha.telefone.valor, textoDeBoasVindasDoPainel(ficha));
    return { enviadaEm: this.relogio.agora() };
  }
}
