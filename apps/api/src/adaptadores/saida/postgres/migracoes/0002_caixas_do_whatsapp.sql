-- Caixa de entrada e de saída do WhatsApp (#47, ADR 0013).
-- A mensagem é gravada antes de o webhook responder 200; a resposta ao agricultor é gravada antes do envio.
create table entradas_do_whatsapp (
  chave                text primary key,
  -- Some quando a entrada é concluída: o conteúdo já está na ficha.
  mensagem             jsonb,
  estado               text not null,
  tentativas           integer not null default 0,
  proxima_tentativa_em timestamptz,
  -- Só o tipo do erro, nunca a mensagem do driver ou do provedor.
  erro                 text,
  recebida_em          timestamptz not null,
  atualizada_em        timestamptz not null
);
create index entradas_a_processar on entradas_do_whatsapp (recebida_em)
  where estado in ('recebida', 'falhou');

create table respostas_do_whatsapp (
  chave                text primary key,
  ficha_id             text not null,
  telefone             text not null,
  -- Esvaziado ao confirmar o envio: o texto já está na linha do tempo da ficha.
  texto                text not null,
  estado               text not null,
  tentativas           integer not null default 0,
  proxima_tentativa_em timestamptz,
  erro                 text,
  criada_em            timestamptz not null,
  atualizada_em        timestamptz not null
);
create index respostas_a_enviar on respostas_do_whatsapp (criada_em) where estado = 'pendente';
