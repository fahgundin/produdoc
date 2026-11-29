import type {
  AvaliacaoAmbiental,
  EntradaDeVerificacaoAmbiental,
  RegistroDeVerificacaoAmbiental,
  ResumoDaAvaliacaoAmbiental,
} from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Relogio } from '../portas/relogio';
import { exigirPermissaoNasAcoes } from './acoes-de-regularizacao';

/**
 * Avaliações ambientais por imóvel (#85). Todas abrem a ficha pelo `AcessoAFichas`: valem a
 * visibilidade por instituição (ficha de outra instituição é 404) e a trilha de acesso. Escrever segue
 * a regra das ações de regularização: só em ficha da instituição de quem está logado e, em lead com
 * responsável, só ele ou o administrador. O autor é sempre o usuário da sessão: a origem do resultado
 * (relato, consulta automatizada, avaliação) não substitui a pessoa que registra.
 *
 * Nenhum caso de uso aqui consulta órgão externo, muda documento, etapa ou fala com a família.
 */

const OBJETO = 'avaliação ambiental';

export interface EntradaRegistrarAvaliacaoAmbiental {
  ator: Ator;
  fichaId: string;
  imovel: { descricao: string; identificador?: string };
}

export class RegistrarAvaliacaoAmbiental {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
  ) {}

  async executar({
    ator,
    fichaId,
    imovel,
  }: EntradaRegistrarAvaliacaoAmbiental): Promise<AvaliacaoAmbiental> {
    const ficha = await this.acesso.abrir(
      ator,
      fichaId,
      'alterou',
      exigirPermissaoNasAcoes(ator, OBJETO),
    );
    const avaliacao = ficha.registrarAvaliacaoAmbiental(
      { id: this.ids.novo(), imovel },
      ator.usuarioId,
      this.relogio.agora(),
    );
    await this.acesso.salvar(ficha);
    return avaliacao;
  }
}

export type EntradaRegistrarVerificacaoAmbiental = EntradaDeVerificacaoAmbiental & {
  ator: Ator;
  fichaId: string;
  avaliacaoId: string;
};

/** Acrescenta uma versão de verificação; as anteriores continuam no histórico da avaliação. */
export class RegistrarVerificacaoAmbiental {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar({
    ator,
    fichaId,
    avaliacaoId,
    ...verificacao
  }: EntradaRegistrarVerificacaoAmbiental): Promise<{
    avaliacao: AvaliacaoAmbiental;
    registro: RegistroDeVerificacaoAmbiental;
  }> {
    const ficha = await this.acesso.abrir(
      ator,
      fichaId,
      'alterou',
      exigirPermissaoNasAcoes(ator, OBJETO),
    );
    const registro = ficha.registrarVerificacaoAmbiental(
      avaliacaoId,
      verificacao,
      ator.usuarioId,
      this.relogio.agora(),
    );
    await this.acesso.salvar(ficha);
    return { avaliacao: ficha.avaliacaoAmbiental(avaliacaoId), registro };
  }
}

/** Avaliações completas, com todas as versões e evidências (só para quem vê a ficha). */
export class ListarAvaliacoesAmbientais {
  constructor(private readonly acesso: AcessoAFichas) {}

  async executar(ator: Ator, fichaId: string): Promise<readonly AvaliacaoAmbiental[]> {
    return (await this.acesso.abrir(ator, fichaId, 'visualizou')).avaliacoesAmbientais;
  }
}

/**
 * Resumo por imóvel e por verificação: o que foi verificado, quando, resultado, limitações e próxima
 * providência. Serve ao painel e à API; um uso pelo bot (fora desta entrega) precisa decidir antes
 * quem é o `Ator` e o que dizer à família, e nunca pode apresentar o resumo como regularidade ambiental.
 */
export class ConsultarResumoDasAvaliacoesAmbientais {
  constructor(private readonly acesso: AcessoAFichas) {}

  async executar(ator: Ator, fichaId: string): Promise<ResumoDaAvaliacaoAmbiental[]> {
    return (await this.acesso.abrir(ator, fichaId, 'visualizou')).resumoDasAvaliacoesAmbientais();
  }
}
