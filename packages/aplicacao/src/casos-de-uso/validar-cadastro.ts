import {
  ehTipoDeDocumento,
  ASSUNTOS_DO_ITEM,
  AUTOR_SISTEMA,
  Cpf,
  SITUACOES_DO_ITEM,
  montarRelatorio,
  temCamposMinimos,
  verificacoesDeterministicas,
  type FichaFamilia,
  type IndicadorDeValidacao,
  type ItemDoRelatorio,
} from '@produdoc/dominio';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import type {
  CamposParaValidar,
  EntradaDoValidador,
  PoliticaDeProvedorDeValidacao,
  ValidadorDeCadastro,
} from '../portas/validador-de-cadastro';

export type ResultadoDaValidacao =
  | { validada: true; indicador: IndicadorDeValidacao }
  | {
      validada: false;
      motivo: 'ficha-nao-encontrada' | 'fora-da-coleta' | 'campos-minimos-faltando' | 'ficha-mudou';
    };

const MAX_FALAS = 20;
const MAX_TEXTO = 400;

const limpar = (texto: string) => Cpf.mascararEmTexto(texto).trim().slice(0, MAX_TEXTO);

/**
 * Descarta o que o validador devolveu fora do formato: assunto ou situação desconhecidos, sem
 * justificativa ou sem evidência. A origem é sempre `agente`, e CPF digitado no texto é mascarado.
 */
export function itensValidosDoAgente(brutos: readonly ItemDoRelatorio[]): ItemDoRelatorio[] {
  const itens: ItemDoRelatorio[] = [];
  for (const b of brutos) {
    if (
      !ASSUNTOS_DO_ITEM.includes(b?.assunto) ||
      !SITUACOES_DO_ITEM.includes(b?.situacao) ||
      typeof b.justificativa !== 'string' ||
      typeof b.evidencia !== 'string'
    ) {
      continue;
    }
    const justificativa = limpar(b.justificativa);
    const evidencia = limpar(b.evidencia);
    if (!justificativa || !evidencia) continue;
    itens.push({
      assunto: b.assunto,
      situacao: b.situacao,
      justificativa,
      evidencia,
      origem: 'agente',
    });
  }
  return itens;
}

/** O que o validador vê da ficha: o mínimo, sem CPF, telefone, nome do responsável nem nomes de membros. */
export function entradaDoValidador(
  ficha: FichaFamilia,
  verificacoes: readonly ItemDoRelatorio[],
  podeUsarProvedorExterno: boolean,
): EntradaDoValidador {
  const campos: CamposParaValidar = {};
  for (const nome of ['areaHectares', 'tipoDePosse', 'atividades', 'rendaAnualEstimada'] as const) {
    const c = ficha.dados.campo(nome);
    if (c) {
      Object.assign(campos, {
        [nome]: {
          valor: c.valor,
          origem: c.origem,
          confirmacao: c.confirmacao,
          precisaRevisao: c.precisaRevisao === true,
        },
      });
    }
  }
  return {
    municipio: ficha.municipio,
    uf: ficha.uf,
    campos,
    membros: (ficha.dados.campo('membros')?.valor ?? []).map((m) => ({
      parentesco: m.parentesco,
      ...(m.idade !== undefined ? { idade: m.idade } : {}),
    })),
    documentos: ficha.checklist.ativos.map((d) => ({
      tipo: ehTipoDeDocumento(d.id) ? d.id : 'item-personalizado',
      situacao: d.situacao,
    })),
    falas: ficha.eventos
      .flatMap((e) => (e.tipo === 'mensagem-recebida' ? [limpar(e.texto)] : []))
      .slice(-MAX_FALAS),
    verificacoes: verificacoes.map((v) => ({ assunto: v.assunto, situacao: v.situacao })),
    podeUsarProvedorExterno,
  };
}

/**
 * Valida o cadastro antes de o lead chegar ao intermediário (#26).
 *
 * Quando roda: a ficha do WhatsApp está em `em-coleta` e já tem os campos mínimos (área, posse e
 * atividades). Roda depois de cada relato do agricultor até isso acontecer; antes disso nada muda.
 * O que faz: as verificações determinísticas (domínio) rodam primeiro e sozinhas valem; o validador
 * (porta) só acrescenta achados. A ficha passa por `em-validacao`, recebe o relatório e segue para
 * `novo-lead`, "pronto" ou "precisa de atenção". Falha do validador não trava o lead: fica só o que
 * as verificações apuraram.
 * O que NUNCA faz: alterar dado, confirmar campo, escrever ao agricultor. Só anexa o relatório.
 * As perguntas de volta ao agricultor (itens `perguntar-ao-agricultor`) são das issues #12 e #13.
 */
export class ValidarCadastro {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly validador: ValidadorDeCadastro,
    private readonly politica: PoliticaDeProvedorDeValidacao,
    private readonly relogio: Relogio,
  ) {}

  async executar(fichaId: string): Promise<ResultadoDaValidacao> {
    const ficha = await this.repositorio.buscarPorId(fichaId);
    if (!ficha) return { validada: false, motivo: 'ficha-nao-encontrada' };
    if (ficha.etapa !== 'em-coleta') return { validada: false, motivo: 'fora-da-coleta' };
    if (!temCamposMinimos(ficha.dados))
      return { validada: false, motivo: 'campos-minimos-faltando' };

    const verificacoes = verificacoesDeterministicas(ficha.foto());
    let identificacao: string;
    let doAgente: ItemDoRelatorio[] = [];
    try {
      const r = await this.validador.validar(
        entradaDoValidador(ficha, verificacoes, this.politica.provedorExternoPermitido(ficha)),
      );
      identificacao = r.identificacao;
      doAgente = itensValidosDoAgente(r.itens);
    } catch {
      identificacao = 'verificacoes (validador indisponível)';
    }

    // O validador pode demorar (provedor externo): se a ficha mudou nesse intervalo, o laudo ficaria
    // velho. Não grava; a próxima mensagem do agricultor valida de novo.
    const atual = await this.repositorio.buscarPorId(fichaId);
    if (!atual || atual.atualizadaEm.getTime() !== ficha.atualizadaEm.getTime()) {
      return { validada: false, motivo: 'ficha-mudou' };
    }

    const agora = this.relogio.agora();
    const relatorio = montarRelatorio(verificacoes, doAgente, identificacao, agora);
    atual.mudarEtapa('em-validacao', AUTOR_SISTEMA, agora);
    atual.registrarValidacao(relatorio, agora);
    atual.mudarEtapa(
      'novo-lead',
      AUTOR_SISTEMA,
      agora,
      `Validação concluída: ${relatorio.indicador === 'pronto' ? 'pronto' : 'precisa de atenção'}`,
    );
    await this.repositorio.salvar(atual);
    return { validada: true, indicador: relatorio.indicador };
  }
}
