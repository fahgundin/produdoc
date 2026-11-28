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

/** Quem fez a ação: `sistema` para automações, ou o id do intermediário. */
export type Autor = string;

export interface Atribuicao {
  instituicaoId: string;
  intermediarioId?: string;
}

/** Eventos da ficha: base da linha do tempo (#21). Append-only. */
export type EventoDaFicha =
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
    }
  | {
      /** Convite ao WhatsApp enviado pelo painel, com o consentimento declarado por quem atende (#20). */
      tipo: 'boas-vindas-enviada';
      em: Date;
      autor: Autor;
      telefone: string;
      consentimentoConfirmadoPor: Autor;
    };
