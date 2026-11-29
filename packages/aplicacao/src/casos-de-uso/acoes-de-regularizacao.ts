import type {
  AlteracaoDeAcao,
  AndamentoDasAcoes,
  EntradaDeAcao,
  EstadoDaAcao,
  FichaFamilia,
} from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { RepositorioDeUsuarios } from '../portas/acesso';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Relogio } from '../portas/relogio';
import { exigirDestinoPermitido, exigirDonoDoLeadOuAdmin } from './acompanhamento';

/**
 * Ações de regularização das pendências (#57). Todas abrem a ficha pelo `AcessoAFichas`: valem a
 * visibilidade por instituição e a trilha de acesso. O autor é sempre o usuário da sessão.
 * Nenhuma delas muda documento nem fala com a família.
 */

/**
 * Quem pode registrar ou mudar ações. A ficha precisa ser de uma instituição: na fila geral o texto
 * livre (descrição, protocolo, justificativa) ficaria visível a todas. Em lead com responsável vale a
 * regra das demais ações sobre a ficha.
 */
export const exigirPermissaoNasAcoes =
  (ator: Ator, objeto = 'ações') =>
  (ficha: FichaFamilia) => {
    if (ficha.instituicaoId !== ator.instituicaoId) {
      throw new ErroDeAplicacao(
        'ACOES_EXIGEM_INSTITUICAO',
        `A ficha ainda está na fila geral. Assuma o atendimento antes de registrar ${objeto}.`,
      );
    }
    exigirDonoDoLeadOuAdmin(ator)(ficha);
  };

const SO_O_ADMINISTRADOR = 'Só o administrador define um colega como responsável pela ação';

export type EntradaCriarAcao = Omit<EntradaDeAcao, 'id' | 'responsavelId'> & {
  ator: Ator;
  fichaId: string;
  /** Sem valor: quem está logado. Para um colega, só o administrador. */
  responsavelId?: string;
};

export class CriarAcaoDeRegularizacao {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, fichaId, ...entrada }: EntradaCriarAcao): Promise<FichaFamilia> {
    const responsavelId = (entrada.responsavelId ?? ator.usuarioId).trim();
    const ficha = await this.acesso.abrir(ator, fichaId, 'alterou', async (f) => {
      exigirPermissaoNasAcoes(ator)(f);
      // Em branco, quem recusa é o domínio (responsável obrigatório).
      if (responsavelId) {
        await exigirDestinoPermitido(this.usuarios, ator, responsavelId, SO_O_ADMINISTRADOR);
      }
    });
    ficha.criarAcao(
      { ...entrada, id: this.ids.novo(), responsavelId },
      ator.usuarioId,
      this.relogio.agora(),
    );
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

export interface EntradaAlterarAcao {
  ator: Ator;
  fichaId: string;
  acaoId: string;
  mudancas: AlteracaoDeAcao;
}

export class AlterarAcaoDeRegularizacao {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, fichaId, acaoId, mudancas }: EntradaAlterarAcao): Promise<FichaFamilia> {
    const responsavelId = mudancas.responsavelId?.trim();
    const ficha = await this.acesso.abrir(ator, fichaId, 'alterou', async (f) => {
      exigirPermissaoNasAcoes(ator)(f);
      const atual = f.acoes.find((a) => a.id === acaoId);
      // Só a troca de responsável é uma atribuição; manter o atual não pede permissão.
      if (atual && responsavelId && responsavelId !== atual.responsavelId) {
        await exigirDestinoPermitido(this.usuarios, ator, responsavelId, SO_O_ADMINISTRADOR);
      }
    });
    ficha.alterarAcao(acaoId, mudancas, ator.usuarioId, this.relogio.agora());
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

export interface EntradaMudarEstadoDaAcao {
  ator: Ator;
  fichaId: string;
  acaoId: string;
  estado: EstadoDaAcao;
  /** Obrigatória para concluir (justificativa ou evidência). */
  justificativa?: string;
}

/** Muda o estado, conclui ou reabre uma ação. */
export class MudarEstadoDaAcao {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaMudarEstadoDaAcao): Promise<FichaFamilia> {
    const { ator, fichaId, acaoId, estado, justificativa } = entrada;
    const ficha = await this.acesso.abrir(ator, fichaId, 'alterou', exigirPermissaoNasAcoes(ator));
    ficha.mudarEstadoDaAcao(acaoId, estado, ator.usuarioId, this.relogio.agora(), justificativa);
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

/**
 * Andamento resumido das ações de uma ficha, sem texto livre. Serve hoje ao painel e à API; um uso
 * pelo bot (fora desta entrega) precisa decidir antes quem é o `Ator` e o que dizer à família.
 */
export class ConsultarAndamentoDasAcoes {
  constructor(private readonly acesso: AcessoAFichas) {}

  async executar(ator: Ator, fichaId: string): Promise<AndamentoDasAcoes> {
    return (await this.acesso.abrir(ator, fichaId, 'visualizou')).andamentoDasAcoes();
  }
}
