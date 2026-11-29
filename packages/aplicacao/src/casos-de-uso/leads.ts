import type { FichaFamilia, Usuario } from '@produdoc/dominio';
import { podeVerFicha, type AcessoAFichas, type Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { RepositorioDeUsuarios } from '../portas/acesso';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';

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
 * Antes de agir: a ficha ainda é lead e não está com um colega. Só o próprio responsável ou o
 * administrador da instituição mexem num lead que já tem dono.
 */
const exigirLeadDisponivelPara = (ator: Ator) => (ficha: FichaFamilia) => {
  ficha.exigirLead();
  const dono = ficha.intermediarioId;
  if (dono && dono !== ator.usuarioId && ator.papel !== 'administrador-da-instituicao') {
    throw new ErroDeAplicacao('ACESSO_NEGADO', 'Este lead está com outra pessoa da instituição');
  }
};

/** Quem está logado assume o lead para a própria instituição e começa a conferência. */
export class AssumirLead {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(ator: Ator, fichaId: string): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(ator, fichaId, 'alterou', exigirLeadDisponivelPara(ator));
    ficha.assumirLead(
      { instituicaoId: ator.instituicaoId, intermediarioId: ator.usuarioId },
      this.relogio.agora(),
    );
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

export class DescartarLead {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(ator: Ator, fichaId: string, motivo: string): Promise<FichaFamilia> {
    const ficha = await this.acesso.visivel(ator, fichaId);
    exigirLeadDisponivelPara(ator)(ficha);
    // O motivo é validado pelo domínio antes de o acesso entrar na trilha.
    ficha.descartarLead(motivo, ator.usuarioId, this.relogio.agora());
    await this.acesso.registrar(ator, fichaId, 'alterou');
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

/** Pessoas ativas da instituição de quem está logado: para distribuir leads e mostrar quem atende. */
export class ListarColegas {
  constructor(private readonly usuarios: RepositorioDeUsuarios) {}

  async executar(ator: Ator): Promise<Usuario[]> {
    return (await this.usuarios.listarDaInstituicao(ator.instituicaoId)).filter((u) => u.ativo);
  }
}
