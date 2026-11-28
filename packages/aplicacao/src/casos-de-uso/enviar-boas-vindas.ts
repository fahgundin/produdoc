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
 * Convida para o WhatsApp uma família que o próprio intermediário cadastrou no painel.
 * - Sem consentimento confirmado por quem atende, nada é enviado.
 * - Só vale para ficha de origem `painel` da instituição do ator: fila geral e fichas do WhatsApp
 *   não recebem o convite (o texto diz que alguém atendeu a família pessoalmente).
 * - Uma vez por ficha: o envio fica registrado na ficha (evento `boas-vindas-enviada`, com quem
 *   confirmou o consentimento e o telefone) e um segundo pedido é recusado sem enviar nada.
 *   Se o envio falhar, nada é registrado e o pedido pode ser repetido.
 * - Depois do envio a ficha é relida (como em `ResponderAoAgricultor`), para não apagar o que o webhook
 *   gravou durante a chamada de rede; o texto enviado entra na linha do tempo como mensagem automática.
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
    const { ator } = entrada;
    const ficha = await this.acesso.abrir(ator, entrada.fichaId, 'alterou');
    if (ficha.origem !== 'painel' || ficha.instituicaoId !== ator.instituicaoId) {
      throw new ErroDeAplicacao(
        'BOAS_VINDAS_NAO_PERMITIDA',
        'Só a instituição que cadastrou a família pelo painel pode enviar as boas-vindas',
      );
    }
    if (ficha.boasVindasEnviadasEm) {
      throw new ErroDeAplicacao(
        'BOAS_VINDAS_JA_ENVIADAS',
        'As boas-vindas já foram enviadas para esta ficha',
      );
    }
    const texto = textoDeBoasVindasDoPainel(ficha);
    await this.mensageiro.enviarTexto(ficha.telefone.valor, texto);

    const atual = await this.acesso.recarregar(entrada.fichaId);
    const enviadaEm = this.relogio.agora();
    // Um pedido simultâneo pode ter registrado o convite antes: a mensagem saiu, só não repete o registro.
    if (!atual.boasVindasEnviadasEm) atual.registrarBoasVindas(ator.usuarioId, enviadaEm);
    atual.registrarMensagemAutomatica(texto, enviadaEm);
    await this.acesso.salvar(atual);
    return { enviadaEm };
  }
}
