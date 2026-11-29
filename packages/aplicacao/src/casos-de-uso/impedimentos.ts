import type {
  AlteracaoDeImpedimento,
  EntradaDeImpedimento,
  EstadoDoImpedimento,
  FichaFamilia,
  OrigemDoImpedimento,
  ResumoDeImpedimentos,
} from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import type { RepositorioDeUsuarios } from '../portas/acesso';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Relogio } from '../portas/relogio';
import { exigirDestinoPermitido } from './acompanhamento';
import { exigirPermissaoNasAcoes } from './acoes-de-regularizacao';

/**
 * Impedimentos além da documentação (#76). Todos abrem a ficha pelo `AcessoAFichas`: valem a
 * visibilidade por instituição e a trilha de acesso, com a mesma regra de permissão das ações de
 * regularização (ficha de uma instituição; em lead com responsável, só ele ou o administrador).
 * O autor é sempre o usuário da sessão. Nenhum deles muda documento, etapa ou fala com a família, e
 * nenhum decide concessão ou recusa de crédito: só registram o que foi informado.
 */

const SO_O_ADMINISTRADOR = 'Só o administrador define um colega como responsável pelo impedimento';

export type EntradaRegistrarImpedimento = Omit<EntradaDeImpedimento, 'id' | 'responsavelId'> & {
  ator: Ator;
  fichaId: string;
  /** Sem valor: quem está logado. Para um colega, só o administrador. */
  responsavelId?: string;
};

export class RegistrarImpedimento {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
  ) {}

  async executar({
    ator,
    fichaId,
    ...entrada
  }: EntradaRegistrarImpedimento): Promise<FichaFamilia> {
    const responsavelId = (entrada.responsavelId ?? ator.usuarioId).trim();
    const ficha = await this.acesso.abrir(ator, fichaId, 'alterou', async (f) => {
      exigirPermissaoNasAcoes(ator, 'impedimentos')(f);
      // Em branco, quem recusa é o domínio (responsável obrigatório).
      if (responsavelId) {
        await exigirDestinoPermitido(this.usuarios, ator, responsavelId, SO_O_ADMINISTRADOR);
      }
    });
    ficha.registrarImpedimento(
      { ...entrada, id: this.ids.novo(), responsavelId },
      ator.usuarioId,
      this.relogio.agora(),
    );
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

export interface EntradaAlterarImpedimento {
  ator: Ator;
  fichaId: string;
  impedimentoId: string;
  mudancas: AlteracaoDeImpedimento;
}

export class AlterarImpedimento {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly relogio: Relogio,
  ) {}

  async executar({
    ator,
    fichaId,
    impedimentoId,
    mudancas,
  }: EntradaAlterarImpedimento): Promise<FichaFamilia> {
    const responsavelId = mudancas.responsavelId?.trim();
    const ficha = await this.acesso.abrir(ator, fichaId, 'alterou', async (f) => {
      exigirPermissaoNasAcoes(ator, 'impedimentos')(f);
      const atual = f.impedimentos.find((i) => i.id === impedimentoId);
      // Só a troca de responsável é uma atribuição; manter o atual não pede permissão.
      if (atual && responsavelId && responsavelId !== atual.responsavelId) {
        await exigirDestinoPermitido(this.usuarios, ator, responsavelId, SO_O_ADMINISTRADOR);
      }
    });
    ficha.alterarImpedimento(impedimentoId, mudancas, ator.usuarioId, this.relogio.agora());
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

export interface EntradaMudarEstadoDoImpedimento {
  ator: Ator;
  fichaId: string;
  impedimentoId: string;
  estado: EstadoDoImpedimento;
  /** De quem veio a informação que motiva a mudança. */
  origem: OrigemDoImpedimento;
  /** Obrigatória para resolver ou descartar (o retorno ou o motivo). */
  justificativa?: string;
}

/** Muda o estado, resolve, descarta ou reabre. O que foi registrado antes permanece no histórico. */
export class MudarEstadoDoImpedimento {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaMudarEstadoDoImpedimento): Promise<FichaFamilia> {
    const { ator, fichaId, impedimentoId, estado, origem, justificativa } = entrada;
    const ficha = await this.acesso.abrir(
      ator,
      fichaId,
      'alterou',
      exigirPermissaoNasAcoes(ator, 'impedimentos'),
    );
    ficha.mudarEstadoDoImpedimento(
      impedimentoId,
      estado,
      origem,
      ator.usuarioId,
      this.relogio.agora(),
      justificativa,
    );
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

/**
 * Resumo dos impedimentos ao lado da prontidão documental, sem texto livre. Serve hoje ao painel e à
 * API; um uso pelo bot (fora desta entrega) precisa decidir antes quem é o `Ator` e o que dizer à
 * família, e não pode apresentar o resumo como decisão de crédito.
 */
export class ConsultarResumoDeImpedimentos {
  constructor(private readonly acesso: AcessoAFichas) {}

  async executar(ator: Ator, fichaId: string): Promise<ResumoDeImpedimentos> {
    return (await this.acesso.abrir(ator, fichaId, 'visualizou')).resumoDeImpedimentos();
  }
}
