import type { MotivoDaAtribuicao } from '../roteamento/roteamento';
import type { EventoDaAcao } from './acao-de-regularizacao';
import type { EventoDoImpedimento } from './impedimento';
import type { NomeDoCampo } from './dados-cadastrais';
import type { SituacaoDeDocumento, TipoDeDocumento } from './documento';

/** Por onde a ficha nasceu. A ficha pode ser criada sem WhatsApp, direto pelo intermediário. */
export type OrigemDaFicha = 'whatsapp' | 'painel';

/**
 * Etapas do acompanhamento do cadastro (o "funil" do intermediário).
 *
 * em-coleta ──▶ em-validacao ──▶ novo-lead ──▶ em-conferencia ⇄ aguardando-agricultor
 *     ▲              │                               │
 *     └──────────────┘                               ▼
 *                                         pronto-para-proposta
 * Qualquer etapa → encerrado (com motivo); encerrado → em-conferencia (reabrir).
 */
export const ETAPAS = [
  'em-coleta',
  'em-validacao',
  'novo-lead',
  'aguardando-agricultor',
  'em-conferencia',
  'pronto-para-proposta',
  'encerrado',
] as const;
export type Etapa = (typeof ETAPAS)[number];

export const TRANSICOES: Record<Etapa, readonly Etapa[]> = {
  'em-coleta': ['em-validacao', 'encerrado'],
  'em-validacao': ['novo-lead', 'em-coleta', 'encerrado'],
  'novo-lead': ['em-conferencia', 'aguardando-agricultor', 'encerrado'],
  'aguardando-agricultor': ['em-conferencia', 'encerrado'],
  'em-conferencia': ['aguardando-agricultor', 'pronto-para-proposta', 'encerrado'],
  'pronto-para-proposta': ['em-conferencia', 'encerrado'],
  encerrado: ['em-conferencia'],
};

/** Ficha do WhatsApp passa pela coleta e validação; a do painel já está com o intermediário. */
export const ETAPA_INICIAL: Record<OrigemDaFicha, Etapa> = {
  whatsapp: 'em-coleta',
  painel: 'em-conferencia',
};

/** Quem fez a ação: `sistema` (automações), `agricultor` (mensagem recebida) ou o id do intermediário. */
export type Autor = string;
export const AUTOR_SISTEMA: Autor = 'sistema';
export const AUTOR_AGRICULTOR: Autor = 'agricultor';

/** Mensagem do agricultor: texto digitado ou transcrição de áudio (rascunho, nunca vira dado sem confirmação). */
export type FormatoDaMensagem = 'texto' | 'transcricao';

export interface Atribuicao {
  instituicaoId: string;
  intermediarioId?: string;
}

/** Eventos da ficha: base da linha do tempo (#21). Append-only. */
export type EventoDaFicha =
  /** Ações de regularização das pendências (#57). */
  | EventoDaAcao
  /** Impedimentos além da documentação (#76). */
  | EventoDoImpedimento
  | { tipo: 'exclusao-de-dados-pedida'; em: Date; autor: Autor }
  | { tipo: 'ficha-criada'; em: Date; autor: Autor; origem: OrigemDaFicha }
  | {
      tipo: 'etapa-alterada';
      em: Date;
      autor: Autor;
      de: Etapa;
      para: Etapa;
      observacao?: string;
    }
  | {
      tipo: 'ficha-atribuida';
      em: Date;
      autor: Autor;
      instituicaoId: string;
      intermediarioId?: string;
      observacao?: string;
      /** Roteamento do lead (#27): por que foi para esta instituição. Ausente na atribuição manual. */
      motivo?: MotivoDaAtribuicao;
    }
  | {
      tipo: 'mensagem-recebida';
      em: Date;
      autor: Autor;
      formato: FormatoDaMensagem;
      /** Texto com CPF mascarado (LGPD): o CPF só entra na ficha pelo campo próprio. */
      texto: string;
      /** Id da mensagem no WhatsApp: a mesma mensagem pode ser entregue mais de uma vez. */
      idExterno?: string;
      /** Foi passada para uma pessoa (pedido de ajuda): fica em destaque até alguém responder. */
      encaminhada: boolean;
    }
  | {
      tipo: 'mensagem-enviada';
      em: Date;
      autor: Autor;
      /** Texto com CPF mascarado. */
      texto: string;
      /** `true` para respostas do bot e avisos; só a resposta de uma pessoa encerra o destaque. */
      automatica: boolean;
    }
  | {
      tipo: 'documento-alterado';
      em: Date;
      autor: Autor;
      documento: TipoDeDocumento;
      de: SituacaoDeDocumento;
      para: SituacaoDeDocumento;
      observacao?: string;
    }
  /** Só o nome do campo: o valor (que pode ter CPF) fica no histórico do dado, não na linha do tempo. */
  | {
      tipo: 'dado-alterado';
      em: Date;
      autor: Autor;
      campo: NomeDoCampo;
      acao: 'registrado' | 'confirmado';
    }
  | {
      /** Convite ao WhatsApp enviado pelo painel, com o consentimento declarado por quem atende (#20). */
      tipo: 'boas-vindas-enviada';
      em: Date;
      autor: Autor;
      telefone: string;
      consentimentoConfirmadoPor: Autor;
    };
