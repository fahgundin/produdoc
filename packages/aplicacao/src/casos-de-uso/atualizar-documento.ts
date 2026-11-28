import type { FichaFamilia, SituacaoDeDocumento, TipoDeDocumento } from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import type { Mensageiro } from '../portas/mensageiro';
import type { Relogio } from '../portas/relogio';
import { textoDoProximoPasso } from './textos';

export interface EntradaAtualizarDocumento {
  ator: Ator;
  fichaId: string;
  tipo: TipoDeDocumento;
  situacao: SituacaoDeDocumento;
  observacao?: string;
}

export interface ResultadoAtualizarDocumento {
  ficha: FichaFamilia;
  /** A mudança foi salva, mas o aviso ao agricultor não saiu (e não há nova tentativa). */
  avisoNaoEnviado: boolean;
}

/**
 * O intermediário atualiza um documento pelo painel.
 * Quando o próximo passo da família muda, o agricultor é avisado pelo WhatsApp.
 * Falha no envio não desfaz nem esconde a mudança: volta como `avisoNaoEnviado`.
 */
export class AtualizarDocumento {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly mensageiro: Mensageiro,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaAtualizarDocumento): Promise<ResultadoAtualizarDocumento> {
    const ficha = await this.acesso.abrir(entrada.ator, entrada.fichaId, 'alterou');

    const passoAntes = ficha.proximoPasso();
    ficha.atualizarDocumento(
      entrada.tipo,
      entrada.situacao,
      this.relogio.agora(),
      entrada.observacao,
      entrada.ator.usuarioId,
    );
    await this.acesso.salvar(ficha);

    const passoDepois = ficha.proximoPasso();
    const mudou =
      passoAntes?.tipo !== passoDepois?.tipo || passoAntes?.situacao !== passoDepois?.situacao;
    if (mudou) {
      const aviso = textoDoProximoPasso(ficha);
      try {
        await this.mensageiro.enviarTexto(ficha.telefone.valor, aviso);
      } catch {
        return { ficha, avisoNaoEnviado: true };
      }
      // Relê antes de registrar o aviso: outra pessoa (ou o webhook) pode ter gravado durante o envio.
      const atual = await this.acesso.recarregar(ficha.id);
      atual.registrarMensagemAutomatica(aviso, this.relogio.agora());
      await this.acesso.salvar(atual);
      return { ficha: atual, avisoNaoEnviado: false };
    }
    return { ficha, avisoNaoEnviado: false };
  }
}
