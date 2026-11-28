import type { NomeDoCampo } from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { LeituraDeAudio } from '../portas/leitura-de-audio';
import type { Relogio } from '../portas/relogio';

type Entrada = { ator: Ator; fichaId: string; campo: NomeDoCampo };

export class RevisarDadoCadastral {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly audios: LeituraDeAudio,
    private readonly relogio: Relogio,
  ) {}

  async marcar({ ator, fichaId, campo }: Entrada) {
    const ficha = await this.acesso.abrir(ator, fichaId, 'alterou');
    ficha.marcarDadoParaPerguntar(campo, this.relogio.agora());
    await this.acesso.salvar(ficha);
    return ficha;
  }

  async ouvir({ ator, fichaId, campo }: Entrada) {
    const ficha = await this.acesso.abrir(ator, fichaId, 'visualizou');
    const dado = ficha.dados.campo(campo);
    const referencia = dado?.confirmacao === 'rascunho' && dado.evidenciaDeAudio?.referencia;
    const audio = ficha.consentiu && referencia ? await this.audios.ler(referencia) : undefined;
    if (!audio) throw new ErroDeAplicacao('AUDIO_INDISPONIVEL', 'Áudio original indisponível');
    return audio;
  }
}
