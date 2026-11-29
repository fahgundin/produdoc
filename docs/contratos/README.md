# Contratos

Há dois tipos de contrato no projeto, e os dois são documentados e testados.

## 1. Contrato HTTP (API ↔ painel, API ↔ Evolution API)

- **Fonte da verdade:** schemas Zod em [`packages/contratos/src`](../../packages/contratos/src).
- **Documento gerado:** [`openapi.json`](openapi.json) (OpenAPI 3.1), gerado por `pnpm contratos:gerar`.
  É versionado e **não se edita à mão**; o CI roda `pnpm contratos:verificar` e falha se estiver desatualizado.
- **Garantias por teste:**
  - `apps/api/test/api.test.ts` valida **toda resposta** da API com o schema do contrato;
  - o mesmo arquivo confere que os enums do contrato estão em sincronia com os do domínio;
  - o painel valida toda resposta recebida (`apps/painel/src/servicos/cliente-api.ts`): se a API sair
    do contrato, o painel mostra erro em vez de dado errado.
- **Versão:** `VERSAO_DO_CONTRATO` em `packages/contratos/src/openapi.ts` (semver).

### Autenticação (desde a v1.0.0)

Todas as rotas do painel exigem `Authorization: Bearer <token>`, obtido em `POST /sessoes`. Sem sessão
válida: **401 `SESSAO_INVALIDA`**. Sem sessão: `POST /sessoes`, `/saude` e `/webhooks/whatsapp`
(este exige o cabeçalho `x-webhook-secret`).

- Cada intermediário vê as fichas da **própria instituição** e os **leads da fila geral** (fichas sem
  instituição que já passaram da validação). Ficha de outra instituição responde **404**, para não revelar
  que existe.
- O autor dos eventos é sempre o usuário da sessão.
- `PUT /fichas/{id}/atribuicao` manda a ficha para a instituição de quem está logado; distribuir para um
  colega exige papel `administrador-da-instituicao` (senão **403 `ACESSO_NEGADO`**).
- Toda leitura e escrita de ficha entra na trilha de acesso (`GET /fichas/{id}/acessos`, só administrador).

### Rotas (v3.12.0)

| Método | Rota                                                            | Quem usa       | Descrição                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------ | --------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/fichas?uf=&municipio=&pendencia=&situacaoDaPendencia=`        | painel         | fila priorizada                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| POST   | `/fichas`                                                       | painel         | cria ficha sem WhatsApp (201, 409 telefone repetido, 422 inválido)                                                                                                                                                                                                                                                                                                                                                                                                                            |
| POST   | `/fichas/{id}/boas-vindas`                                      | painel         | convida a família ao WhatsApp (ver abaixo)                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| GET    | `/fichas/{id}`                                                  | painel         | ficha completa (404)                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| GET    | `/fichas/{id}/exportacao?formato=`                              | painel         | baixa a ficha em `pdf` ou `csv` (200, 404, 422; v3.10.0, ver abaixo)                                                                                                                                                                                                                                                                                                                                                                                                                          |
| PUT    | `/fichas/{id}/documentos/{itemId}`                              | painel         | muda situação; avisa o agricultor se o próximo passo mudar; `avisoNaoEnviado` se o envio falhar (v3.2.0)                                                                                                                                                                                                                                                                                                                                                                                      |
| POST   | `/fichas/{id}/mensagens`                                        | painel         | responde ao agricultor pelo mesmo número do WhatsApp (201, 404, 422)                                                                                                                                                                                                                                                                                                                                                                                                                          |
| POST   | `/fichas/{id}/checagens/embargo`                                | painel         | checa o embargo do Ibama pelo CPF da ficha e grava `consulta-embargo` (200, 403 `CHECAGEM_DE_EMBARGO_DESLIGADA` ou `CHECAGEM_SO_FICHA_FICTICIA`, 404, 422 `CPF_NAO_INFORMADO`, 503 `BASE_DE_EMBARGOS_INDISPONIVEL` ou `BASE_DE_EMBARGOS_DESATUALIZADA`); desligada por padrão (`EMBARGOS_CHECAGEM`); rota desde a v1.1.0; os 403 e o 503 `BASE_DE_EMBARGOS_DESATUALIZADA` desde a v2.1.0 (#50); o 503 `BASE_DE_EMBARGOS_INDISPONIVEL` passou a cobrir data inválida ou futura na v2.3.0 (#59) |
| POST   | `/fichas/{id}/acoes`                                            | painel         | abre uma ação de regularização para uma pendência (201, 403, 404, 422; v3.11.0, ver abaixo)                                                                                                                                                                                                                                                                                                                                                                                                   |
| PUT    | `/fichas/{id}/acoes/{acaoId}`                                   | painel         | altera uma ação aberta (200, 403, 404, 422; v3.11.0)                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| PUT    | `/fichas/{id}/acoes/{acaoId}/estado`                            | painel         | muda o estado, conclui ou reabre a ação (200, 403, 404, 422; v3.11.0)                                                                                                                                                                                                                                                                                                                                                                                                                         |
| GET    | `/fichas/{id}/acoes/andamento`                                  | painel         | andamento resumido das ações, sem texto livre (200, 404; v3.11.0)                                                                                                                                                                                                                                                                                                                                                                                                                             |
| POST   | `/fichas/{id}/impedimentos`                                     | painel         | registra um impedimento além da documentação (201, 403, 404, 422; v3.12.0, ver abaixo)                                                                                                                                                                                                                                                                                                                                                                                                        |
| PUT    | `/fichas/{id}/impedimentos/{impedimentoId}`                     | painel         | muda responsável ou próximo passo de um impedimento aberto (200, 403, 404, 422; v3.12.0)                                                                                                                                                                                                                                                                                                                                                                                                      |
| PUT    | `/fichas/{id}/impedimentos/{impedimentoId}/estado`              | painel         | muda o estado, resolve, descarta ou reabre, com a origem (200, 403, 404, 422; v3.12.0)                                                                                                                                                                                                                                                                                                                                                                                                        |
| GET    | `/fichas/{id}/impedimentos/resumo`                              | painel         | resumo ao lado da prontidão documental, sem texto livre (200, 404; v3.12.0)                                                                                                                                                                                                                                                                                                                                                                                                                   |
| POST   | `/fichas/{id}/avaliacoes-ambientais`                            | painel         | começa a avaliação ambiental de um imóvel (201, 403, 404, 422; v3.13.0, ver abaixo)                                                                                                                                                                                                                                                                                                                                                                                                           |
| POST   | `/fichas/{id}/avaliacoes-ambientais/{avaliacaoId}/verificacoes` | painel         | registra nova versão de verificação (201, 403, 404, 422; v3.13.0)                                                                                                                                                                                                                                                                                                                                                                                                                             |
| GET    | `/fichas/{id}/avaliacoes-ambientais`                            | painel         | avaliações com todas as versões e evidências (200, 404; v3.13.0)                                                                                                                                                                                                                                                                                                                                                                                                                              |
| GET    | `/fichas/{id}/avaliacoes-ambientais/resumo`                     | painel         | resumo por imóvel e verificação, sem selo de regularidade (200, 404; v3.13.0)                                                                                                                                                                                                                                                                                                                                                                                                                 |
| GET    | `/leads`                                                        | painel         | caixa de leads (v3.8.0, ver abaixo)                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| POST   | `/leads/{id}/assumir`                                           | painel         | assume o lead (200, 403, 404, 409 `LEAD_INDISPONIVEL`; v3.8.0)                                                                                                                                                                                                                                                                                                                                                                                                                                |
| POST   | `/leads/{id}/descartar`                                         | painel         | encerra o lead com motivo (200, 403, 404, 409, 422 `MOTIVO_OBRIGATORIO`; v3.8.0)                                                                                                                                                                                                                                                                                                                                                                                                              |
| POST   | `/leads/{id}/atribuicao`                                        | painel         | define quem vai atender o lead (200, 403, 404, 409, 422 `INTERMEDIARIO_INVALIDO`; v3.8.0)                                                                                                                                                                                                                                                                                                                                                                                                     |
| GET    | `/colegas`                                                      | painel         | pessoas ativas da própria instituição, só id e nome (v3.8.0)                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| POST   | `/webhooks/whatsapp`                                            | Evolution      | eventos da instância; 200 depois de gravar a mensagem na caixa de entrada e antes de atender, 401 sem o segredo, 500 se não conseguiu gravar (a Evolution reenvia; desde a v2.7.0); desde a v2.0.0                                                                                                                                                                                                                                                                                            |
| GET    | `/saude`                                                        | infraestrutura | `{ ok: true }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

**Debug (v2.4.0, compatível):** as rotas `/debug/*` só existem no listener de debug (`127.0.0.1:DEBUG_PORTA`,
padrão 3334), nunca na API principal (docs/debug.md, ADR 0011). O OpenAPI descreve o 403 `DEBUG_RESTRITO`
(acesso negado), o 403 `DEBUG_SO_FICTICIO` (`POST /debug/mensagens` e `GET /debug/conversas/{telefone}` com
telefone fora das famílias fictícias) e o cabeçalho `x-produdoc-debug: 1`, exigido em todo POST/PUT (ou um
`Origin` do app de debug), com ou sem `DEBUG_TOKEN`.

Erros seguem sempre `{ "codigo": "...", "mensagem": "..." }`. Códigos estáveis: `FICHA_NAO_ENCONTRADA`,
`TELEFONE_JA_CADASTRADO`, `ENTRADA_INVALIDA`, `CPF_INVALIDO`, `TELEFONE_INVALIDO`, `NOME_INVALIDO`,
`UF_INVALIDA`, `OBSERVACAO_OBRIGATORIA`, `ERRO_INTERNO` e, dos dados cadastrais, `CAMPO_VAZIO`,
`CAMPO_CONFERIDO_PELO_INTERMEDIARIO`, `AREA_INVALIDA`, `RENDA_INVALIDA`, `TEXTO_VAZIO`,
`TIPO_DE_POSSE_INVALIDO`, `ATIVIDADES_VAZIAS`, `ATIVIDADE_INVALIDA`, `PARENTESCO_INVALIDO`,
`IDADE_INVALIDA`, `DATA_INVALIDA`, `MAIS_DE_UM_RESPONSAVEL` e, do acompanhamento,
`TRANSICAO_INVALIDA`, `MOTIVO_OBRIGATORIO`, `PENDENCIAS_ABERTAS`, `INSTITUICAO_OBRIGATORIA`,
`AUTOR_OBRIGATORIO`, das ações de regularização, `ACOES_EXIGEM_INSTITUICAO`, `ACAO_NAO_ENCONTRADA` (404),
`ACAO_CONCLUIDA`, `ITEM_SEM_PENDENCIA`, `DESCRICAO_OBRIGATORIA`, `PROXIMO_PASSO_OBRIGATORIO`,
`JUSTIFICATIVA_OBRIGATORIA` e `DEPENDENCIA_INCOMPATIVEL`, dos impedimentos, `IMPEDIMENTO_NAO_ENCONTRADO` (404),
`IMPEDIMENTO_FECHADO`, `ORIGEM_INCOMPATIVEL`, `RESPONSAVEL_OBRIGATORIO` e `TEXTO_LONGO_DEMAIS` (tipo, origem e estado fora da lista saem como `ENTRADA_INVALIDA`; valem também
`ACOES_EXIGEM_INSTITUICAO`, `PROXIMO_PASSO_OBRIGATORIO`, `JUSTIFICATIVA_OBRIGATORIA` e `TRANSICAO_INVALIDA`), das avaliações ambientais,
`AVALIACAO_AMBIENTAL_NAO_ENCONTRADA` (404), `IMOVEL_OBRIGATORIO`, `IMOVEL_JA_AVALIADO`, `FONTE_OBRIGATORIA`,
`FONTE_NAO_PERMITE_CONCLUIR`, `RELATO_NAO_CONCLUI`, `EVIDENCIA_OBRIGATORIA`, `EVIDENCIA_DESCONHECIDA`,
`EVIDENCIA_COM_LINK`, `DATA_DA_CONSULTA_INVALIDA`, `MOTIVO_OBRIGATORIO`, `LIMITACAO_OBRIGATORIA`,
`PROXIMA_PROVIDENCIA_OBRIGATORIA`, `DESCRICAO_DO_ESCOPO_OBRIGATORIA` e `ACAO_DESCONHECIDA`, da conversa, `MENSAGEM_VAZIA` e `MENSAGEM_LONGA_DEMAIS` e, de acesso, `CREDENCIAIS_INVALIDAS` (401), `SESSAO_INVALIDA` (401),
`ACESSO_NEGADO` (403), `LEAD_INDISPONIVEL` (409), `INTERMEDIARIO_INVALIDO` (422), `CONSENTIMENTO_NAO_CONFIRMADO` (422), `BOAS_VINDAS_NAO_PERMITIDA` (422), `BOAS_VINDAS_JA_ENVIADAS` (409) e, das checagens, `CPF_NAO_INFORMADO` (422), `CONSENTIMENTO_AUSENTE` (403, só na checagem automática, sem rota ainda), `CHECAGEM_DE_EMBARGO_DESLIGADA` (403, padrão até a #9), `CHECAGEM_SO_FICHA_FICTICIA` (403), `BASE_DE_EMBARGOS_INDISPONIVEL` (503, base ausente, corrompida, ilegível ou com data inválida ou futura) e `BASE_DE_EMBARGOS_DESATUALIZADA` (503, base mais velha que o limite).

`ENTRADA_INVALIDA` traz, além de `mensagem`, a lista estruturada `campos` (`{ campo, motivo }`), para o painel
mostrar cada erro no campo certo.

`content-type: application/json` com corpo vazio vale como sem corpo (#129): rota que não pede corpo funciona,
e rota que exige responde 422 `ENTRADA_INVALIDA`.

### Boas-vindas ao WhatsApp (`POST /fichas/{id}/boas-vindas`)

- Corpo `{ consentimentoConfirmado: true }`: quem atende confirma que a família autorizou receber mensagens
  no número cadastrado. Com `false`: **422 `CONSENTIMENTO_NAO_CONFIRMADO`**, nada é enviado.
- Só vale para ficha criada pelo painel (`origem: painel`) **da instituição de quem pede**. Lead da fila geral,
  ficha do WhatsApp ou ficha sem instituição: **422 `BOAS_VINDAS_NAO_PERMITIDA`**. Ficha de outra instituição: 404.
- **Uma vez por ficha:** o envio vira o evento `boas-vindas-enviada` (autor, telefone e quem confirmou o
  consentimento); um segundo pedido responde **409 `BOAS_VINDAS_JA_ENVIADAS`** sem reenviar. Se o envio falhar,
  nada é registrado e o pedido pode ser repetido.

### Caixa de leads (v3.8.0, compatível, #17)

- `GET /leads` traz as fichas em `novo-lead` visíveis a quem está logado: primeiro as sem intermediário
  responsável e, em cada grupo, as que esperam há mais tempo.
- Cada lead tem primeiro contato, município, o resumo do coletado (só os **nomes** dos dados preenchidos,
  nunca os valores), o indicador do validador e, dos itens que não estão `ok`, só assunto e situação.
  A justificativa e a evidência são texto livre e não vão na lista, que não entra na trilha de acesso.
- `semResponsavelAlemDoPrazo`: sem intermediário há **mais de** `diasParaAlerta` dias corridos desde que
  virou lead. O prazo vem de `LEADS_DIAS_SEM_RESPONSAVEL` (padrão 3).
- `POST /leads/{id}/assumir` atribui a ficha a quem está logado e a move para `em-conferencia`.
- `POST /leads/{id}/atribuicao` (`{ "intermediarioId": "..." }`) define quem vai atender; o lead continua
  na caixa até alguém assumir. Para um colega, só o administrador.
- `POST /leads/{id}/descartar` (`{ "motivo": "..." }`, até 500 caracteres, CPF mascarado) encerra a
  ficha. Descartar um lead da fila geral o encerra para todas as instituições.
- Lead com responsável só é alterado por ele ou pelo administrador (403 `ACESSO_NEGADO`). A regra vale
  também em `PUT /fichas/{id}/atribuicao` e `PUT /fichas/{id}/etapa` enquanto a ficha está em `novo-lead`.
- Ficha que já saiu de `novo-lead`, ou ação simultânea sobre o mesmo lead, responde 409
  `LEAD_INDISPONIVEL`: de dois pedidos ao mesmo tempo, só um grava. A garantia é entre as ações da
  caixa; as outras gravações da ficha continuam sem controle de versão.

### Roteamento do lead (v3.14.0, compatível, #27)

Ordem e regras na [ADR 0018](../adr/0018-roteamento-do-lead.md).

- `PUT /instituicoes/minha` (só administrador; senão 403 `ACESSO_NEGADO`) cadastra ou altera a
  instituição de quem está logado: `nome`, `tipo` (`cooperativa-de-credito`, `banco`, `ater`,
  `sindicato`, `ong`, `orgao-publico`), `municipios` (de MT; a resposta traz o nome oficial; fora de MT,
  422 `MUNICIPIO_INVALIDO`), `apelidos` e `intermediarios` (`nome`, `apelidos`, `usuarioId` opcional, que
  precisa ser colega ativo; senão 422 `INTERMEDIARIO_INVALIDO`). O `codigoDeConvite` nasce no primeiro
  cadastro e não muda.
- `GET /instituicoes/minha` devolve o cadastro com `codigoDeConvite` e `mensagemDeConvite` (o texto que o
  QR põe no WhatsApp); sem cadastro, 404 `INSTITUICAO_NAO_CADASTRADA`.
- `GET /instituicoes` lista id, nome, tipo e municípios de todas, **sem** o código de convite: é a lista
  de destinos para reencaminhar.
- `POST /leads/{id}/reencaminhar` (`{ "instituicaoId": "...", "observacao": "..." }`) passa o lead que
  chegou para a instituição de quem está logado a outra cadastrada; dono do lead ou administrador. Lead
  da fila geral: 403 (quem quiser atendê-lo o assume). Mesma instituição: 422 `MESMA_INSTITUICAO`. A
  resposta é `FichaAposAtualizarDocumento` (com `avisoNaoEnviado`), e quem reencaminhou deixa de ver a
  ficha.
- `ficha-atribuida` na linha do tempo ganhou `motivo`: `convite`, `citacao`, `municipio` (automáticos,
  autor `sistema`) ou `reencaminhado`. Ausente na atribuição manual dentro da instituição.
- Webhook: `message.locationMessage` (`degreesLatitude`, `degreesLongitude`) é aceito. A coordenada fica
  só na ficha e não sai em nenhuma resposta; a linha do tempo mostra só o município aproximado.

### Orientações de regularização (v3.15.0, compatível, #54)

Como resolver a pendência de um requisito do catálogo: finalidade, passos, documentos a levar, serviço e
canais de atendimento, UF (e municípios, opcionais) e regras de perfil (as mesmas do catálogo, sem `ufs`
nem `municipios`). É conteúdo curado por uma pessoa, com **fonte** (link http/https) obrigatória: sem ela,
422 `FONTE_OBRIGATORIA` (ou `FONTE_INVALIDA`).

- Escrita só pelo administrador (senão 403 `ACESSO_NEGADO`); leitura por qualquer intermediário.
- `POST /orientacoes` (`requisitoId` do catálogo, senão 404) cria o **rascunho** na versão 1.
  `PUT /orientacoes/{id}/rascunho` substitui o rascunho aberto ou abre a próxima versão; a versão
  publicada nunca muda.
- `POST /orientacoes/{id}/publicacao` (`{ "versao": n }`, a versão revisada; outra: 409
  `VERSAO_DESATUALIZADA`) publica o rascunho. Quem publica fica em `revisao.por` e `revisao.em`. A versão
  publicada antes passa a `retirado` ("Substituída pela versão n").
- `POST /orientacoes/{id}/retirada` (`{ "motivo": "..." }`) tira a versão publicada do atendimento.
- `GET /orientacoes`, `GET /orientacoes/{id}` (todas as versões e `versaoPublicada`) e
  `GET /orientacoes/{id}/versoes/{versao}` (versão histórica, em qualquer estado).
- `GET /fichas/{id}/checklist/itens/{itemId}/orientacao` (visibilidade da ficha; entra na trilha como
  `visualizou`): só versão **publicada**, da UF da ficha, do município confirmado quando a orientação é
  municipal, e cujas regras valem para o perfil. Vence a mais específica (municipal antes de estadual; com
  regra de perfil antes de geral). Nenhuma, ou duas igualmente específicas, responde
  `tipo: "sem-orientacao-confiavel"` com `motivo` (`ausente` ou `conflito`) e `encaminhamento: "humano"`.
  Com orientação, `orientacaoId` + `versao.versao` identificam o conteúdo entregue. Item avulso não tem
  orientação (`requisitoId: null`).

### Unidades de atendimento (v3.16.0, compatível, #55)

Onde a família resolve a pendência de um requisito: nome, órgão/instituição, serviços (cada um ligado a um
requisito do catálogo), municípios de MT atendidos, endereço, contatos, atendimento remoto, agendamento
(nulo = não se sabe), coordenadas (opcionais) e **fonte** obrigatória. Detalhes em
[`docs/integracoes/unidades-de-atendimento.md`](../integracoes/unidades-de-atendimento.md).

- Escrita e busca externa só pelo administrador (senão 403 `ACESSO_NEGADO`); leitura por qualquer
  intermediário.
- `POST /unidades-de-atendimento` cria `a-verificar` (requisito inexistente: 404). `PUT .../{id}` troca os
  dados e volta a `a-verificar`. `POST .../{id}/publicacao` publica (quem publica fica em `verificacao`);
  `POST .../{id}/retirada` (`{ "motivo": "..." }`) retira.
- `POST /unidades-de-atendimento/busca-externa` (`requisitoId`, `municipio`): `nao-configurada` (sem
  provedor, padrão), `indisponivel` (fonte falhou, nada gravado) ou `concluida` com as `novas` (sempre
  `a-verificar`, `origem: busca-externa` com provedor e data), `repetidas` e `invalidas`.
- `GET /fichas/{id}/checklist/itens/{itemId}/unidades-de-atendimento` (visibilidade da ficha; entra na
  trilha como `visualizou`): `municipio-necessario` (`ausente`, `nao-confirmado`, `nao-reconhecido`),
  `sem-unidade` (`encaminhamento: "humano"`; também em item avulso, com `requisitoId: null`) ou `unidades`
  com até 3 `opcoes` (serviço, endereço, contato, fonte, `verificadaEm`, `atendeOMunicipio` e `distancia`),
  `haOpcaoLocal`, `proximidade` (`calculada`, `parcial`, `nao-calculada`) e a `referencia` usada.
  `distancia` é sempre `tipo: "linha-reta"` até a sede municipal, nunca distância por estrada nem tempo de
  viagem; nula quando não dá para calcular.

### Acompanhamento do cadastro

`FichaResumo` traz `etapa`, `instituicaoId`, `intermediarioId` e `aguardandoResposta`; `FichaDetalhe` traz
`eventos`, a linha do tempo, do mais antigo ao mais novo. O `autor` de cada evento é o usuário da sessão
(até a v0.3.0 ele vinha no corpo), `sistema` (bot e automações) ou `agricultor` (mensagem recebida).

### Pendências e prontidão (v3.9.0, compatível, #19)

- `GET /fichas?pendencia={requisitoId}` traz só as fichas visíveis em que o requisito está no checklist,
  não dispensado e ainda não conferido. `situacaoDaPendencia` (`pendente`, `enviado` ou `irregular`)
  restringe à situação; sem `pendencia`, vale para qualquer item. Combina com os demais filtros.
  Item avulso (fora do catálogo) só entra no filtro por situação. `conferido` ou `pendencia` vazia: 422.
- `FichaDetalhe.checklist.prontidao`: `pronta`, `exigidos`, `conferidos`, `pendentes`, `enviados`,
  `irregulares` e a contagem por camada. Itens dispensados não contam, e checklist sem item exigido não
  está pronto. É prontidão **documental**: não diz nada sobre aprovação de crédito.

### Exportação da ficha (v3.10.0, compatível, #22)

`GET /fichas/{id}/exportacao?formato=pdf|csv` devolve `application/pdf` ou `text/csv; charset=utf-8`.

- Anexo `ficha-cadastral-{id}-AAAA-MM-DD.{formato}` (data de Mato Grosso, sem dado pessoal), com
  `cache-control: private, no-store`.
- É acesso à ficha: mesma visibilidade da consulta (outra instituição: 404) e entra na trilha de acesso
  como `visualizou`. Formato ausente ou desconhecido: 422 `ENTRADA_INVALIDA`.
- **Identificação** (nome do responsável, CPF, telefone, município, UF) sai sempre, com a situação dos
  documentos CPF e RG/CNH, ou o aviso de que o requisito padrão não está no checklist da ficha. Só os
  requisitos padrão (ids `cpf` e `identidade`) são procurados: requisito próprio da instituição ou item
  avulso equivalente aparece apenas na seção do checklist.
- **Dados cadastrais** só têm valor quando `confirmado-pelo-intermediario`. Rascunho, confirmado pelo
  agricultor e nunca informado saem como `Pendente`, sem valor. Dado conferido e marcado para perguntar de
  novo sai com o valor e esse aviso na situação. Histórico, transcrição, áudio, anexos e linha do tempo
  não saem.
- **Checklist:** todos os itens (inclusive dispensados, com o motivo), órgão emissor, observação e
  prontidão documental. Observação e motivo são texto livre de quem atende (ou da checagem de embargo).
- CPF sempre mascarado, inclusive o digitado em texto livre.
- **PDF:** usa as fontes padrão; caractere fora delas (emoji, outros alfabetos) vira a letra sem acento ou
  `?`. O CSV mantém o texto original.

#### CSV

UTF-8 com BOM, separador `;`, linhas terminadas em CRLF e todos os campos entre aspas (aspas dobradas;
quebras de linha ficam dentro do campo). Valor que a planilha leria como fórmula (começa por `=`, `+`, `-`
ou `@`, mesmo depois de espaços, ou por tab ou quebra de linha) ganha um apóstrofo na frente.

As colunas são sempre estas, nesta ordem (`COLUNAS_DO_CSV_DA_FICHA` em `packages/contratos`). Renomear,
reordenar ou retirar coluna, ou renomear uma `Seção` ou um `Campo` fixo, é mudança incompatível.

| Coluna          | Conteúdo                                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------------------------- |
| `Seção`         | bloco da linha (tabela abaixo)                                                                             |
| `Grupo`         | `Membro N` ou a camada do checklist (`1. Pessoais` a `4. Ambiental`); vazio nos demais                     |
| `Campo`         | o que a linha informa; no checklist, o nome do item                                                        |
| `Valor`         | vazio quando pendente; números em formato brasileiro (`1.234,5`), datas `DD/MM/AAAA`                       |
| `Situação`      | conferência do dado ou do documento; vazia na identificação (menos nos documentos), na prontidão e na data |
| `Órgão emissor` | só nos itens do checklist, quando cadastrado                                                               |
| `Observação`    | só nos itens do checklist: observação, ou `Motivo da dispensa: ...`                                        |

| `Seção`                             | Linhas (`Campo`), nesta ordem                                                                                                                                                                               |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Identificação`                     | `Nome do responsável`, `CPF`, `Telefone`, `Município`, `UF`, `Documento CPF`, `Documento RG / CNH`                                                                                                          |
| `Dados da família e da propriedade` | sempre as oito: `Comunidade`, `Área (ha)`, `Tipo de posse`, `Atividades produtivas`, `Renda anual estimada (R$)`, `Linha de crédito`, `O que quer fazer com o crédito`, `Membros da família` (a quantidade) |
| `Membros da família`                | só com o dado conferido; por membro: `Nome`, `Parentesco`, `Idade`, `Data de nascimento`, `CPF`                                                                                                             |
| `Checklist de documentos`           | `Prontidão documental` e uma linha por item, na ordem das camadas                                                                                                                                           |
| `Exportação`                        | `Data e hora (horário de Cuiabá)`                                                                                                                                                                           |

Situações de dado: `Pendente`, `Conferido pelo intermediário`, `Conferido pelo intermediário, marcado para
perguntar de novo`. De documento: `Pendente`, `Enviado, a conferir`, `Conferido`, `Irregular`,
`Dispensado` e, na identificação, `Requisito padrão não está no checklist desta ficha`.

### Ações de regularização (v3.11.0, compatível, #57)

`FichaDetalhe.acoes` traz as ações das pendências, abertas e concluídas, na ordem de criação. As três rotas
de escrita devolvem a ficha atualizada.

- `POST /fichas/{id}/acoes`: `itemId`, `descricao` e `proximoPasso` obrigatórios; `responsavelId` (sem valor,
  quem está logado), `dependeDe` (sem valor, `instituicao`), `acompanharEm`, `orgao`, `protocolo` e
  `dataDoProtocolo` opcionais. A ação nasce `a-iniciar`. O item precisa estar no checklist (404
  `ITEM_NAO_ENCONTRADO`), não dispensado (422 `ITEM_DISPENSADO`) e não conferido (422 `ITEM_SEM_PENDENCIA`).
- `PUT /fichas/{id}/acoes/{acaoId}`: só o que for enviado muda; `null` apaga um opcional. Ação concluída
  responde 422 `ACAO_CONCLUIDA` (reabra antes). Enquanto `aguardando-orgao`, `dependeDe` é `orgao` e outro
  valor responde 422 `DEPENDENCIA_INCOMPATIVEL`.
- `PUT /fichas/{id}/acoes/{acaoId}/estado`: `{ estado, justificativa? }`. De `a-iniciar` para qualquer outro;
  entre `em-andamento` e `aguardando-orgao`; das abertas para `concluida`; de `concluida` para
  `em-andamento` ou `aguardando-orgao` (reabrir). Fora disso: 422 `TRANSICAO_INVALIDA`. Concluir sem
  `justificativa`: 422 `JUSTIFICATIVA_OBRIGATORIA`; nas demais mudanças ela é opcional.
- **Concluir não muda o documento**, a prontidão nem a etapa, não avisa a família e não declara regularidade
  ambiental. Para conferir o item continua valendo `PUT /fichas/{id}/documentos/{itemId}`.
- **Acesso:** vale a visibilidade da ficha (outra instituição: 404) e a trilha de acesso. Escrever exige ficha
  de uma instituição: na fila geral responde 422 `ACOES_EXIGEM_INSTITUICAO`. Qualquer pessoa da instituição
  registra; em lead com responsável, só ele ou o administrador; pôr um **colega** como responsável é só do
  administrador (403 `ACESSO_NEGADO`; pessoa de fora ou inativa: 422 `INTERMEDIARIO_INVALIDO`).
- **Histórico:** a linha do tempo ganha `acao-criada` (`descricao`), `acao-alterada` (`alteracoes`, com
  `campo`, `de` e `para`) e `estado-da-acao-alterado` (`de`, `para`, `justificativa`), todos com `acaoId`,
  `itemId` e autor.
- **Dados pessoais:** CPF digitado em descrição, próximo passo, órgão e justificativa é mascarado antes de
  gravar. No protocolo, que pode ter 11 algarismos, só é mascarado o que confere nos dígitos verificadores ou
  está escrito como `000.000.000-00`. As ações não vão na fila nem na caixa de leads.
- `GET /fichas/{id}/acoes/andamento` devolve `AndamentoDasAcoes`: `abertas`, `concluidas` e, de cada ação
  aberta, `id`, `itemId`, `estado`, `dependeDe`, `acompanharEm` e `atualizadaEm`. Sem texto livre, órgão,
  protocolo ou pessoas. É o contrato para uma consulta futura pelo bot; hoje o bot não o usa.
- Limites (422 `ENTRADA_INVALIDA`): descrição e próximo passo 500, justificativa 1000, órgão 200,
  protocolo 100. Datas em `AAAA-MM-DD`.

### Impedimentos além da documentação (v3.12.0, compatível, #76)

`FichaDetalhe.impedimentos` traz os impedimentos, abertos e fechados, na ordem de registro, e
`FichaDetalhe.resumoDeImpedimentos` traz o resumo. As três rotas de escrita devolvem a ficha atualizada.
É um **registro do que foi informado**, não uma decisão: não há tipo "sem garantia" nem estado "aceito", e
nenhuma resposta recomenda contratação nem diz que o crédito foi liberado ou recusado.

- `POST /fichas/{id}/impedimentos`: `tipo`, `origem` e `proximoPasso` obrigatórios; `estado` inicial
  (`a-avaliar` ou `ativo`; sem valor, `ativo` para `retorno-da-instituicao` e `a-avaliar` nos demais),
  `justificativa` (obrigatória no tipo `outro`, 422 `JUSTIFICATIVA_OBRIGATORIA`) e `responsavelId` (sem
  valor, quem está logado) opcionais. Tipos: `documental`, `garantia-nao-informada`, `garantia-a-avaliar`,
  `garantia-insuficiente-ou-recusada`, `valor-disponivel-insuficiente`, `aguardando-analise` e `outro`.
  Origens: `relato-do-produtor`, `consultor`, `retorno-da-instituicao`. Garantia insuficiente ou recusada só
  com origem `retorno-da-instituicao`; valor insuficiente com origem `relato-do-produtor` só em
  `a-avaliar` (422 `ORIGEM_INCOMPATIVEL`).
- `PUT /fichas/{id}/impedimentos/{impedimentoId}`: só `responsavelId` e `proximoPasso`; a justificativa
  registrada nunca muda. Impedimento fechado responde 422 `IMPEDIMENTO_FECHADO` (reabra antes).
- `PUT /fichas/{id}/impedimentos/{impedimentoId}/estado`: `{ estado, origem, justificativa? }`. De
  `a-avaliar` e de `ativo` para qualquer outro estado; de `resolvido` e `descartado` só para `a-avaliar`
  ou `ativo` (reabrir). Fora disso: 422 `TRANSICAO_INVALIDA`. Resolver e descartar exigem `justificativa`
  (o retorno ou o motivo): 422 `JUSTIFICATIVA_OBRIGATORIA`. O registro anterior não é apagado:
  `justificativa` e `origem` originais ficam no impedimento e nos eventos, e o fechamento atual sai em
  `fechamento`.
- **Independência:** nenhuma rota de impedimento muda documento, prontidão ou etapa, nem avisa a família, e
  conferir documentos não resolve impedimento. `resumoDeImpedimentos.prontidaoDocumental` vem só do
  checklist e `atendimentoImpedido` (há impedimento `ativo`) só dos impedimentos.
- **Acesso:** o mesmo das ações de regularização: visibilidade da ficha (outra instituição: 404), trilha de
  acesso, ficha da fila geral responde 422 `ACOES_EXIGEM_INSTITUICAO`, em lead com responsável só ele ou o
  administrador, e pôr um **colega** como responsável é só do administrador (403 `ACESSO_NEGADO`; pessoa de
  fora ou inativa: 422 `INTERMEDIARIO_INVALIDO`).
- **Histórico:** a linha do tempo ganha `impedimento-registrado` (`origem`, `estado`, `justificativa`),
  `impedimento-alterado` (`alteracoes`, com `campo`, `de` e `para`) e `estado-do-impedimento-alterado`
  (`de`, `para`, `origem`, `justificativa`), todos com `impedimentoId`, `impedimento` (o tipo) e autor.
- **Dados pessoais:** CPF digitado em justificativa e próximo passo é mascarado antes de gravar. Os
  impedimentos não vão na fila nem na caixa de leads.
- `GET /fichas/{id}/impedimentos/resumo` devolve `ResumoDeImpedimentos`: `prontidaoDocumental`,
  `atendimentoImpedido`, `abertos`, `fechados` e, de cada impedimento aberto, `id`, `tipo`, `estado`,
  `origem` e `atualizadoEm`. Sem texto livre nem pessoas. É o contrato para uma consulta futura pelo bot;
  hoje o bot não o usa e não há conversa nova sobre o assunto.
- Limites (422 `ENTRADA_INVALIDA`): justificativa 1000, próximo passo 500.

### Avaliações ambientais por imóvel (v3.13.0, compatível, #85)

Registro do que foi verificado sobre a situação ambiental de **um imóvel** da ficha, separado da conferência
documental. Não há selo de "regularidade ambiental": cada verificação tem o próprio resultado, que vale só
para ela (escopo, fonte, data e alcance). A ficha (`FichaDetalhe`) não muda: as avaliações saem por rotas
próprias.

- `POST /fichas/{id}/avaliacoes-ambientais`: `{ imovel: { descricao, identificador? } }`. Uma ficha pode
  ter vários imóveis; o mesmo imóvel (mesma descrição e identificador, sem diferenciar maiúsculas e espaços)
  responde 422 `IMOVEL_JA_AVALIADO`. Devolve a `AvaliacaoAmbiental` (201).
- `POST /fichas/{id}/avaliacoes-ambientais/{avaliacaoId}/verificacoes`: acrescenta uma versão e devolve a
  avaliação com ela no fim de `registros` (201). Campos: `escopo` (`car-apresentado`, `embargo-ibama`,
  `outro` com `descricaoDoEscopo`), `origem` (`relato-do-produtor`, `consulta-automatizada`,
  `avaliacao-do-intermediario`), `fonte` (`nome`, `situacao`: `disponivel`, `indisponivel`,
  `desatualizada`), `consultadoEm` (ISO; no futuro, 422 `DATA_DA_CONSULTA_INVALIDA`), `alcance` (`imovel`,
  `cpf-do-titular`, `nao-identificado`), `resultado`, e os opcionais `motivo`, `limitacao`, `evidencias`,
  `acaoId` e `proximaProvidencia`. Regras (422):
  - `sem-pendencia-identificada` exige fonte `disponivel` (`FONTE_NAO_PERMITE_CONCLUIR`), origem que não
    seja `relato-do-produtor` (`RELATO_NAO_CONCLUI`) e ao menos uma evidência (`EVIDENCIA_OBRIGATORIA`);
  - sem conclusão (`nao-verificado`, `inconclusivo`) ou com fonte que não está `disponivel`, `motivo` é
    obrigatório (`MOTIVO_OBRIGATORIO`);
  - fora do alcance `imovel`, `limitacao` é obrigatória (`LIMITACAO_OBRIGATORIA`): consulta pelo CPF do
    titular, como a checagem de embargo (#23), não identifica o imóvel;
  - todo resultado que não seja `sem-pendencia-identificada` pede `proximaProvidencia`
    (`PROXIMA_PROVIDENCIA_OBRIGATORIA`);
  - evidência é `{ tipo: 'documento-da-ficha', itemId }` (item do checklist desta ficha, senão
    `EVIDENCIA_DESCONHECIDA`) ou `{ tipo: 'referencia-interna', referencia }` (protocolo, recibo; link é
    recusado com `EVIDENCIA_COM_LINK`). Nenhum arquivo é exposto: o anexo continua sob as permissões da ficha;
  - `acaoId` precisa ser uma ação de regularização (#57) desta ficha (`ACAO_DESCONHECIDA`). Protocolos da
    #77 entram quando ela existir.
- `GET /fichas/{id}/avaliacoes-ambientais`: `{ avaliacoes }`, com todas as versões e evidências.
- `GET /fichas/{id}/avaliacoes-ambientais/resumo`: por imóvel e por verificação, a versão `atual`
  (resultado, origem, fonte, data, alcance, motivo, limitação, próxima providência, ação e quantas
  evidências), `versoes`, `precisaNovaVerificacao` e `ultimaConclusiva` (a última conclusão anterior,
  quando a atual pede nova verificação; só histórico). Sem pessoas nem evidências. É o contrato para o
  painel e para uma consulta futura pelo bot; hoje o bot não o usa.
- **Independência:** nenhuma rota de avaliação muda documento, checklist, etapa ou avisa a família, e
  conferir documento não muda a avaliação.
- **Acesso:** o mesmo das ações de regularização (outra instituição: 404; fila geral: 422
  `ACOES_EXIGEM_INSTITUICAO`; lead com responsável: só ele ou o administrador). O autor é sempre o usuário
  da sessão: a origem não substitui a conferência humana.
- **Dados pessoais:** CPF digitado nos textos é mascarado antes de gravar (no identificador do imóvel e na
  referência, só o que confere como CPF).
- Limites (422 `ENTRADA_INVALIDA`): descrição do imóvel 300, identificador 100, descrição do escopo 200,
  fonte 200, motivo e limitação 1000, próxima providência 500, referência 300, até 20 evidências.

### Revisão de dados cadastrais (v3.1.0)

- `GET /fichas/{id}` retorna a origem, a confirmação e o histórico de cada campo preenchido.
  Para rascunhos com evidência de áudio e consentimento ativo, pode trazer `evidenciaDeAudio`,
  com o trecho associado e a indicação de que existe uma referência para reprodução.
- `GET /fichas/{id}/dados/{campo}/audio` devolve o áudio original (`audio/ogg`), sem cache.
  Requer sessão, visibilidade sobre a ficha e consentimento ativo. Áudio expirado ou sem vínculo
  comprovado com o campo responde 404. Fichas gravadas antes da associação podem não ter esse vínculo.
- `POST /fichas/{id}/dados/{campo}/perguntar-novamente` registra a marca para o intermediário.
  A confirmação ou correção encerra a marca. O botão não envia mensagem.
- `PUT /fichas/{id}/dados/membros` aceita `preservarCpfDaPosicao` (índice a partir de zero)
  em um membro editado, junto com `versaoDosMembros` igual a `registradoEm` da lista exibida.
  Caso a versão esteja desatualizada, responde 409 `DADO_DESATUALIZADO`. O CPF sai sempre mascarado.

### Linha do tempo (v2.2.0, #21)

Tipos de evento: `ficha-criada`, `etapa-alterada`, `ficha-atribuida`, `boas-vindas-enviada` (v1.2.0) e, desde a v2.2.0,
`mensagem-recebida` (`formato`: `texto` ou `transcricao`, esta é rascunho), `mensagem-enviada`
(`automatica`: `true` para o bot e avisos), `documento-alterado` (`documento`, `de`, `para`) e
`dado-alterado` (`campo`, `acao`: `registrado` ou `confirmado`; **nunca traz o valor**, porque pode ser CPF).

- `mensagem-recebida.encaminhada = true` (pedido de ajuda) fica em destaque, na fila e na ficha
  (`aguardandoResposta`), **até uma pessoa responder**. Resposta automática do bot não conta.
- `POST /fichas/{id}/mensagens` (`{ "texto": "..." }`) envia pela porta `Mensageiro` (mesmo número do
  WhatsApp) e só então registra o evento; se o envio falhar, nada é registrado. O tamanho é regra do
  domínio: vazio (ou só espaços) responde 422 `MENSAGEM_VAZIA`, mais de 4096 caracteres 422
  `MENSAGEM_LONGA_DEMAIS`, corpo sem `texto` 422 `ENTRADA_INVALIDA`. Respeita a visibilidade por
  instituição (ficha de outra instituição responde 404).
- **CPF em mensagem:** qualquer sequência de 11 dígitos (com ou sem pontos, traço ou espaços) é
  mascarada (`***.982.247-**`) antes de entrar na linha do tempo, na mensagem do agricultor e na do
  intermediário (a mensagem enviada ao agricultor sai como foi escrita). Telefone com DDD, que também
  tem 11 dígitos, é mascarado junto: preferimos errar para o lado da privacidade.
- **Webhook do WhatsApp:** cada mensagem recebida guarda o `key.id` da Evolution (`idExterno`, interno),
  e uma entrega repetida do mesmo id é ignorada mesmo depois de reiniciar a API (os ids em memória da
  ADR 0009 continuam valendo). Se a resposta do bot falhar, a mensagem recebida fica na ficha e a falha
  vai para o log sem o texto.
- **Falhas e concorrência:** se o envio der certo e o salvamento falhar, a mensagem saiu mas não fica na
  linha do tempo (caixa de saída/outbox virá com a persistência real, #15). Depois de enviar, a ficha é
  relida e o evento é aplicado sobre a versão mais recente, para não apagar o que o webhook gravou durante
  o envio; bloqueio otimista de verdade também é do #15.
- **Autores reservados:** `sistema` e `agricultor` não podem ser id de usuário.
- A fila mostra primeiro as fichas com `aguardandoResposta`, depois as com documento irregular.

### Catálogo e checklist da ficha (desde a v3.0.0, ADR 0014)

Desde a v3.3.0, `POST /requisitos/previsao-de-aplicabilidade` recebe regras propostas e,
opcionalmente, as anteriores. Devolve as fichas visíveis que passam ou deixam de atender aos
critérios. A prévia usa os dados confirmados do perfil e não grava nenhuma ficha.

`POST /fichas/{id}/checklist/montagem` aceita `simular: true` para devolver a ficha proposta
sem gravar. Na confirmação, o painel envia os IDs na ordem prevista em `itensPrevistos`. A API
recalcula a montagem e devolve 409 `PREVISAO_DESATUALIZADA` se a lista ou o modelo previsto mudou.

O catálogo alerta para requisitos ativos sem revisão há mais de seis meses por padrão. O limite
pode ser ajustado na tela para a consulta atual.

`FichaDetalhe.checklist` substitui `documentos`: `modeloId`, `itens` (todos, inclusive dispensados, na ordem
das camadas) e `historico` (`modelo-aplicado`, `item-acrescentado`, `item-dispensado`, `item-reativado`,
`item-alterado`, `situacao-alterada`, do mais antigo ao mais novo). Cada item é cópia do requisito no momento
da montagem (`id`, `requisitoId`, `origem`, `nome`, `nomeSimples`, `descricao`, `camada`, `orgaoEmissor`,
`linkDeReferencia`, `validadeEmDias`, `situacao`, `observacao`, `dispensa`). `proximoPasso` é um item e o
`progresso` conta só os itens não dispensados. Mudar o catálogo não altera fichas já montadas.
O catálogo é global: qualquer intermediário lê, só o `administrador-da-instituicao` escreve (senão 403).
`linhaDeCredito` é um dado cadastral novo (kebab-case) e entra no perfil que escolhe o modelo e as regras.

### Dados cadastrais (`FichaDetalhe.dadosCadastrais`)

Campos: `comunidade`, `areaHectares`, `tipoDePosse`, `atividades`, `rendaAnualEstimada`, `linhaDeCredito`, `membros`.
Só aparecem os já informados. Cada um tem `valor`, `origem` (`audio`, `texto`, `foto`, `intermediario`),
`confirmacao` (`rascunho`, `confirmado-pelo-agricultor`, `confirmado-pelo-intermediario`),
`registradoEm`, `confirmadoEm`, `precisaRevisao` e `historico` (versões anteriores, com `substituidoEm`).
`precisaRevisao` (desde a v2.1.0) é `true` quando o dado veio da fala do agricultor com confiança baixa e o intermediário deve conferir; some quando ele confirma ou corrige (ADR 0008).
Membros saem com `cpfMascarado`; o CPF aberto só é aceito na entrada.

**Dados pessoais:** CPF (do responsável e dos membros) só sai mascarado (`cpfMascarado`). Nunca acrescente CPF aberto a um contrato.

### Variantes novas em respostas

Variante nova em uma união de **saída** (como um tipo novo de evento da linha do tempo) conta como mudança
**compatível** (sobe a minor), e por isso **todo cliente deve tolerar tipos desconhecidos**. O painel
ignora evento de tipo que não conhece (`apps/painel/src/servicos/cliente-api.ts`); evento de tipo
conhecido e malformado continua sendo erro de contrato.

### Como mudar a API

1. Altere o schema em `packages/contratos`.
2. `pnpm contratos:gerar` e confira o diff do `openapi.json`.
3. Escreva/ajuste o teste de contrato em `apps/api/test` (ele deve falhar).
4. Implemente a rota/caso de uso até passar.
5. **Mudança compatível** (campo novo opcional na entrada, campo novo na saída, rota nova): sobe a minor.
   **Incompatível** (remover/renomear campo, mudar tipo, novo obrigatório na entrada): sobe a major,
   escreve ADR e coloca o label `contrato-incompativel` no PR.

## 2. Contratos internos (portas)

As interfaces em [`packages/aplicacao/src/portas`](../../packages/aplicacao/src/portas) são o contrato
entre o núcleo e a infraestrutura. Cada porta tem um comentário com o que garante.

| Porta                       | Garante                                                                                                                                                                                                                                      | Adaptadores                                                                                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `RepositorioDeFichas`       | salvar/buscar por id e telefone (com ou sem o nono dígito)/listar com filtro; devolve cópias (sem referência compartilhada); `salvarLead` confere etapa e responsável e grava numa operação só                                               | em memória (MVP)                                                                                                                  |
| `Mensageiro`                | envia texto a um telefone no formato `55DDDNÚMERO` (com ou sem o nono dígito)                                                                                                                                                                | Evolution API, console (dev), espião (teste)                                                                                      |
| `ConsultaDeEmbargos`        | embargos ativos do Ibama por CPF sobre base já carregada, com a data da base; base ausente = erro, nunca "sem embargo"                                                                                                                       | arquivo indexado (`embargos:atualizar`), fixo (teste)                                                                             |
| `ConsentimentoDeConsulta`   | se a ficha consentiu com consultas automáticas (#9)                                                                                                                                                                                          | nenhum consentimento (até a #9), fixo (teste)                                                                                     |
| `Transcritor`               | devolve texto de um áudio; o resultado é **rascunho**                                                                                                                                                                                        | indisponível (MVP), fixo (teste)                                                                                                  |
| `ExtratorDeDados`           | sugere valores para campos vazios a partir da fala, com confiança e trecho; não grava; recebe a fala e nomes de campos (nunca CPF, telefone ou nome da ficha; a fala pode citar nomes); um campo nunca é sugestão e "não sei" ao mesmo tempo | por regras (padrão), Claude (opcional: `ANTHROPIC_API_KEY` + `EXTRACAO_COM_CLAUDE=sim`, até haver consentimento #9), fixo (teste) |
| `PoliticaDeExtracaoExterna` | decide se a fala de uma ficha pode ir a um extrator de terceiros; `false` ou erro = só o extrator local (#9)                                                                                                                                 | demonstração: só ficha fictícia                                                                                                   |
| `Relogio`, `GeradorDeId`    | tempo e ids injetáveis para testes determinísticos                                                                                                                                                                                           | sistema/UUID, fixo/sequencial                                                                                                     |
| `GeradorDeExportacao`       | arquivo só com o que recebe do domínio; texto que o formato não representa não derruba nem corrompe; não guarda nem loga o conteúdo                                                                                                          | CSV, PDF (`pdfkit`), espião (teste)                                                                                               |
| `RepositorioDeInstituicoes` | salvar/buscar por id e pelo código de convite/listar por id; devolve cópias (#27)                                                                                                                                                            |
| `LocalizadorDeMunicipio`    | município de MT (nome oficial) de uma coordenada, ou nada; pode ser aproximado; não guarda nem registra a coordenada (#27)                                                                                                                   |

Mudar a assinatura de uma porta exige atualizar todos os adaptadores e dublês no mesmo PR.
Adaptador novo de persistência tem de passar na bateria `apps/api/test/contratos-das-portas.ts`, que roda contra a memória e o PostgreSQL ([docs/persistencia.md](../persistencia.md)).

### Validação do cadastro (v2.5.0, compatível, #26)

`FichaDetalhe.validacao` traz o relatório do validador (`geradoEm`, `indicador`, `validador` e `itens` com `assunto`, `situacao`, `justificativa`, `evidencia` e `origem`), ou `null` enquanto a ficha não foi validada. `FichaResumo.indicadorDeValidacao` é `pronto`, `precisa-de-atencao` ou `null`. A etapa `em-validacao` existe no `Etapa`. O relatório só aponta e nunca traz CPF (ADR 0012).
