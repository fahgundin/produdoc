-- 0004 — cadastro das instituições que recebem leads (#27).
-- Mesmo desenho das fichas: o objeto inteiro em `documento` (JSONB) e colunas derivadas só para buscar.
-- O código de convite é único: é ele que o QR impresso leva ao WhatsApp do agricultor.

create table instituicoes (
  id                text primary key,
  codigo_de_convite text not null unique,
  documento         jsonb not null,
  criada_em         timestamptz not null,
  atualizada_em     timestamptz not null
);
