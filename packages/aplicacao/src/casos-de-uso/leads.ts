import { ErroDeDominio, type FichaFamilia, type Usuario } from '@produdoc/dominio';
import { podeVerFicha, type AcessoAFichas, type Ator } from '../acesso';
import type { RepositorioDeUsuarios } from '../portas/acesso';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import { exigirDestinoPermitido, exigirDonoDoLeadOuAdmin } from './acompanhamento';

export interface Lead {
  ficha: FichaFamilia;
  leadDesde: Date;
  semResponsavelAlemDoPrazo: boolean;
}

export interface CaixaDeLeads {
  /** Prazo usado no indicador de leads sem responsável. */
  diasParaAlerta: number;
  itens: Lead[];
}

/**
 * Caixa de leads: fichas em `novo-lead` que o ator pode ver. Sem responsável vem primeiro e, dentro de
 * cada grupo, quem espera há mais tempo.
 */
export class ListarLeads {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly relogio: Relogio,
    private readonly diasParaAlerta: number,
  ) {}

  async executar(ator: Ator): Promise<CaixaDeLeads> {
    const agora = this.relogio.agora();
    const fichas = await this.repositorio.listar({ etapa: 'novo-lead' });
    const itens = fichas
      .filter((f) => podeVerFicha(ator, f))
      .map((ficha) => ({
        ficha,
        leadDesde: ficha.leadDesde!,
        semResponsavelAlemDoPrazo: ficha.semResponsavelHaMaisDe(this.diasParaAlerta, agora),
      }))
      .sort(
        (a, b) =>
          Number(Boolean(a.ficha.intermediarioId)) - Number(Boolean(b.ficha.intermediarioId)) ||
          a.leadDesde.getTime() - b.leadDesde.getTime(),
      );
    return { diasParaAlerta: this.diasParaAlerta, itens };
  }
}

/**
 * Toda ação da caixa: confere que a ficha ainda é lead e que o ator pode mexer nela, aplica a mudança
 * e grava só se ninguém chegou antes. A trilha registra apenas a ação que aconteceu.
 */
async function agirNoLead(
  acesso: AcessoAFichas,
  ator: Ator,
  fichaId: string,
  mudar: (ficha: FichaFamilia) => void,
): Promise<FichaFamilia> {
  const ficha = await acesso.visivel(ator, fichaId);
  ficha.exigirLead();
  exigirDonoDoLeadOuAdmin(ator)(ficha);
  const dono = ficha.intermediarioId;
  mudar(ficha);
  if (!(await acesso.salvarLead(ficha, dono))) {
    throw new ErroDeDominio('LEAD_INDISPONIVEL', 'Outra pessoa acabou de mexer neste lead');
  }
  await acesso.registrar(ator, fichaId, 'alterou');
  return ficha;
}

/** Quem está logado assume o lead para a própria instituição e começa a conferência. */
export class AssumirLead {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(ator: Ator, fichaId: string): Promise<FichaFamilia> {
    return agirNoLead(this.acesso, ator, fichaId, (ficha) =>
      ficha.assumirLead(
        { instituicaoId: ator.instituicaoId, intermediarioId: ator.usuarioId },
        this.relogio.agora(),
      ),
    );
  }
}

/** Define quem vai atender, sem tirar a ficha da caixa: ela sai quando a pessoa assumir. */
export class AtribuirLead {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly usuarios: RepositorioDeUsuarios,
    private readonly relogio: Relogio,
  ) {}

  async executar(ator: Ator, fichaId: string, intermediarioId: string): Promise<FichaFamilia> {
    await exigirDestinoPermitido(this.usuarios, ator, intermediarioId);
    return agirNoLead(this.acesso, ator, fichaId, (ficha) =>
      ficha.atribuir(
        { instituicaoId: ator.instituicaoId, intermediarioId },
        ator.usuarioId,
        this.relogio.agora(),
      ),
    );
  }
}

export class DescartarLead {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(ator: Ator, fichaId: string, motivo: string): Promise<FichaFamilia> {
    return agirNoLead(this.acesso, ator, fichaId, (ficha) =>
      ficha.descartarLead(motivo, ator.usuarioId, this.relogio.agora()),
    );
  }
}

/** Pessoas ativas da instituição de quem está logado: para distribuir leads e mostrar quem atende. */
export class ListarColegas {
  constructor(private readonly usuarios: RepositorioDeUsuarios) {}

  async executar(ator: Ator): Promise<Usuario[]> {
    return (await this.usuarios.listarDaInstituicao(ator.instituicaoId)).filter((u) => u.ativo);
  }
}
