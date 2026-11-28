import type { FichaFamilia, SituacaoDeDocumento, TipoDeDocumento } from '@produdoc/dominio';
import { ErroDeAplicacao } from '../erros';
import type { Mensageiro } from '../portas/mensageiro';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import { textoDoProximoPasso } from './textos';

export interface EntradaAtualizarDocumento {
  fichaId: string;
  tipo: TipoDeDocumento;
  situacao: SituacaoDeDocumento;
  observacao?: string;
}

/**
 * O intermediário atualiza um documento pelo painel.
 * Quando o próximo passo da família muda, o agricultor é avisado pelo WhatsApp.
 */
export class AtualizarDocumento {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly mensageiro: Mensageiro,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaAtualizarDocumento): Promise<FichaFamilia> {
    const ficha = await this.repositorio.buscarPorId(entrada.fichaId);
    if (!ficha) throw new ErroDeAplicacao('FICHA_NAO_ENCONTRADA', 'Ficha não encontrada');

    const passoAntes = ficha.proximoPasso();
    ficha.atualizarDocumento(
      entrada.tipo,
      entrada.situacao,
      this.relogio.agora(),
      entrada.observacao,
    );
    await this.repositorio.salvar(ficha);

    const passoDepois = ficha.proximoPasso();
    const mudou =
      passoAntes?.tipo !== passoDepois?.tipo || passoAntes?.situacao !== passoDepois?.situacao;
    if (mudou) {
      await this.mensageiro.enviarTexto(ficha.telefone.valor, textoDoProximoPasso(ficha));
    }
    return ficha;
  }
}
