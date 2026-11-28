import type {
  EntradaDoCampo,
  FichaFamilia,
  NomeDoCampo,
  EntradaMembro,
  OrigemDoDado,
  QuemConfirma,
} from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { MontadorDeChecklist } from '../montador-de-checklist';
import type { Relogio } from '../portas/relogio';

/** Campos que entram nas regras de aplicabilidade (ver `FichaFamilia.perfil`). */
const CAMPOS_DO_PERFIL: readonly NomeDoCampo[] = [
  'tipoDePosse',
  'atividades',
  'areaHectares',
  'linhaDeCredito',
];
type MembroEmRevisao = EntradaMembro & { preservarCpfDaPosicao?: number };

export interface EntradaRegistrarDado<C extends NomeDoCampo = NomeDoCampo> {
  ator: Ator;
  fichaId: string;
  campo: C;
  valor: EntradaDoCampo[C];
  versaoDosMembros?: string;
}

/**
 * O intermediário informa ou corrige um dado cadastral pelo painel (origem `intermediario`).
 * Se o dado faz parte do perfil da ficha, o checklist é completado com os requisitos que passaram a valer.
 * A extração do áudio do agricultor (#11) terá um caso de uso próprio, sem ator do painel.
 */
export class RegistrarDadoCadastral {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
    private readonly montador: MontadorDeChecklist,
  ) {}

  async executar<C extends NomeDoCampo>(entrada: EntradaRegistrarDado<C>): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(entrada.ator, entrada.fichaId, 'alterou');
    const origem: OrigemDoDado = 'intermediario';
    const agora = this.relogio.agora();
    const membroAtual = ficha.dados.campo('membros');
    const valor =
      entrada.campo === 'membros'
        ? ((entrada.valor as MembroEmRevisao[]).map((m) => {
            const { preservarCpfDaPosicao, ...dados } = m;
            if (preservarCpfDaPosicao === undefined) return dados;
            const anterior = membroAtual?.valor[preservarCpfDaPosicao];
            if (!anterior || membroAtual?.registradoEm.toISOString() !== entrada.versaoDosMembros) {
              throw new ErroDeAplicacao(
                'DADO_DESATUALIZADO',
                'A lista foi alterada. Reabra a ficha para tentar novamente.',
              );
            }
            return { ...dados, ...(anterior.cpf ? { cpf: anterior.cpf.valor } : {}) };
          }) as EntradaDoCampo[C])
        : entrada.valor;
    ficha.registrarDado(entrada.campo, valor, origem, agora, undefined, entrada.ator.usuarioId);
    if (CAMPOS_DO_PERFIL.includes(entrada.campo)) {
      await this.montador.aplicar(ficha, agora, entrada.ator.usuarioId);
    }
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

export interface EntradaConfirmarDado {
  ator: Ator;
  fichaId: string;
  campo: NomeDoCampo;
}

/** O intermediário confere um dado que veio do agricultor. Pode completar o checklist. */
export class ConfirmarDadoCadastral {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
    private readonly montador: MontadorDeChecklist,
  ) {}

  async executar(entrada: EntradaConfirmarDado): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(entrada.ator, entrada.fichaId, 'alterou');
    const por: QuemConfirma = 'intermediario';
    const agora = this.relogio.agora();
    ficha.confirmarDado(entrada.campo, por, agora, entrada.ator.usuarioId);
    if (CAMPOS_DO_PERFIL.includes(entrada.campo)) {
      await this.montador.aplicar(ficha, agora, entrada.ator.usuarioId);
    }
    await this.acesso.salvar(ficha);
    return ficha;
  }
}
