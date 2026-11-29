# Unidades de atendimento e proximidade (#55)

Onde a família resolve a pendência de um requisito do catálogo: escritório, balcão ou posto, com os
municípios que atende, endereço, contato, atendimento remoto, agendamento (quando se sabe) e a **fonte**
de onde a informação saiu. Só a unidade **publicada** (verificada por uma pessoa) é indicada.

Indicar uma unidade **não** é rotear lead (#27): a ficha não muda de instituição, e a unidade não recebe
nada.

## Catálogo revisado

- Cadastro pelo administrador (`POST /unidades-de-atendimento`): nasce `a-verificar`.
- Publicação (`POST /unidades-de-atendimento/{id}/publicacao`): quem publica conferiu os dados na fonte
  e fica em `verificacao.por` / `verificacao.em` (a data de verificação).
- Mudou um dado (`PUT`), a unidade volta a `a-verificar` e sai das indicações até nova publicação.
- Retirada (`POST .../retirada`, com motivo) tira a unidade das indicações; o registro fica.
- **Nenhuma unidade real foi carregada.** Unidade real só entra com fonte oficial e verificação humana.

## Indicação para uma pendência

`GET /fichas/{id}/checklist/itens/{itemId}/unidades-de-atendimento`:

1. Usa só o **município confirmado** da ficha. Município dito pelo agricultor ou deduzido da localização
   do WhatsApp (#27) é rascunho: a resposta é `municipio-necessario` (`nao-confirmado`), assim como sem
   município (`ausente`) ou com nome que não é de MT (`nao-reconhecido`). Não se pede localização precisa.
2. Só entram unidades publicadas que prestam o serviço do requisito. Unidade perto que não presta o serviço
   não aparece.
3. Primeiro as que **atendem o município** (a que fica nele antes). Sem nenhuma, as outras que prestam o
   serviço, como **alternativas** (`haOpcaoLocal: false`, `atendeOMunicipio: false` em cada opção).
4. No máximo **3 opções**.
5. Sem unidade, `sem-unidade` com `encaminhamento: "humano"`.

## Proximidade

- Referência: a **sede municipal** do município da ficha (`ReferenciaPorSedeMunicipal`, a mesma tabela de
  sedes do IBGE usada na #27, sem rede). A resposta diz a referência usada e a fonte.
- Distância: **em linha reta** (haversine) da sede até as coordenadas da unidade, em km inteiros,
  `tipo: "linha-reta"`. **Não** é distância por estrada nem tempo de viagem, e não é medida da casa da
  família.
- Só é calculada quando a unidade tem coordenadas conferidas e o município tem referência. Senão,
  `distancia: null` e `proximidade` `parcial` (só algumas opções) ou `nao-calculada`. Nada é estimado.

## Busca em fonte externa (porta `BuscaDeUnidades`)

- `POST /unidades-de-atendimento/busca-externa` (`requisitoId`, `municipio`), só administrador.
- **Provedor: nenhum adotado no MVP** (`SEM_BUSCA_DE_UNIDADES`). A resposta é `nao-configurada` e nada é
  consultado. A escolha de um provedor (ex.: dados abertos de órgãos, API de lugares) precisa de issue
  própria, com custo, limite de consultas e termos de uso registrados aqui.
- Quando houver provedor: o adaptador devolve **poucas** unidades por pedido, com o link da fonte de cada
  uma. Cada resultado novo vira unidade `a-verificar` com `origem: busca-externa` (provedor e data da
  consulta) e **nunca** é indicado sem uma pessoa conferir e publicar. Resultado repetido (mesmo nome e
  município) não é duplicado; resultado sem fonte ou fora de MT é descartado.
- Falha da fonte (rede, cota, resposta inválida): `indisponivel`, sem gravar nada; o catálogo revisado fica
  como estava.

## Bot

O resultado (`IndicadorDeUnidades`) já serve ao bot, mas a conversa sobre locais de atendimento **ainda
não existe**: os textos ao agricultor são curados e precisam de revisão humana (AGENTS.md, seção 1), e
ficam para entrega própria.
