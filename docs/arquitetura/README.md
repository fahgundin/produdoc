# Arquitetura

Arquitetura **hexagonal** (portas e adaptadores), também chamada de arquitetura limpa: o núcleo
(domínio + casos de uso) não sabe que existe HTTP, WhatsApp, banco de dados ou React. Isso permite
trocar o canal ou a persistência sem tocar na regra de negócio, e testar tudo sem infraestrutura.

```
                 ADAPTADORES DE ENTRADA                       ADAPTADORES DE SAÍDA
            (apps/api/src/adaptadores/entrada)          (apps/api/src/adaptadores/saida)

  WhatsApp ──▶ rotas-whatsapp.ts ─┐                    ┌──▶ RepositorioDeFichas ──▶ PostgreSQL / memória (dev)
  (Evolution API)                 │   ┌────────────┐   │
                                  ├──▶│  CASOS DE  │───┼──▶ Mensageiro ──────────▶ console (dev) / Evolution
  Painel ────▶ rotas-fichas.ts ───┘   │    USO     │   │
  (React,                             │ (aplicacao)│   ├──▶ Transcritor ─────────▶ indisponível / serviço de voz
   via HTTP +                         │     │      │   │
   contratos)                         │  DOMÍNIO   │   ├──▶ ConsultaDeEmbargos ──▶ base do Ibama em arquivo
                                      │            │   │
                                      │            │   ├──▶ RepositorioDeInstituicoes, LocalizadorDeMunicipio (#27)
                                      │            │   │
                                      │            │   └──▶ Relogio, GeradorDeId
                                      └────────────┘
                                   portas = interfaces em packages/aplicacao/src/portas

             apps/api/src/composicao.ts liga tudo (raiz de composição)
```

## Camadas e regras de dependência

As setas de dependência apontam **para dentro**. Verificado no CI por `pnpm arquitetura`
(`.dependency-cruiser.cjs`):

| Regra                               | O que proíbe                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| `dominio-puro`                      | `packages/dominio` importar qualquer coisa de fora dele (inclusive bibliotecas) |
| `aplicacao-so-depende-do-dominio`   | casos de uso importarem Fastify, Zod, banco, HTTP, Node...                      |
| `contratos-independentes`           | contratos importarem domínio/aplicação (a forma pública não muda por acidente)  |
| `painel-so-fala-por-contrato`       | o painel importar domínio, aplicação ou a API                                   |
| `entrada-nao-conhece-saida`         | rota/webhook usar adaptador de saída diretamente                                |
| `dubles-so-em-teste-ou-dev`         | código de produção usar dublês de teste                                         |
| `sem-import-quebrado`, `sem-ciclos` | dependência não declarada e ciclos                                              |

Testes (`*.test.ts`) do núcleo podem importar `vitest`.

## Onde colocar cada coisa

| Quero...                                           | Onde                                                                                                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Nova regra sobre a ficha/checklist                 | `packages/dominio` (entidade ou objeto de valor) + teste                                                                                         |
| Nova ação do usuário (agricultor ou intermediário) | novo caso de uso em `packages/aplicacao/src/casos-de-uso` + teste com dublês                                                                     |
| Falar com um sistema externo                       | nova **porta** em `packages/aplicacao/src/portas` + adaptador em `apps/api/src/adaptadores/saida` + dublê em `packages/aplicacao/src/testes`     |
| Nova rota HTTP                                     | schema em `packages/contratos` → `pnpm contratos:gerar` → rota em `apps/api/src/adaptadores/entrada/http` → teste de contrato em `apps/api/test` |
| Nova tela                                          | `apps/painel/src/componentes`, consumindo `ClienteApi`                                                                                           |

## Modelo de domínio (MVP)

- **`FichaFamilia`** (agregado raiz): responsável, telefone (`Telefone`), CPF opcional (`Cpf`), município,
  UF, origem (`whatsapp` | `painel`) e o próprio checklist (`ChecklistDaFicha`).
- **`DadosCadastrais`** (dentro da ficha): comunidade, área, tipo de posse, atividades, renda estimada
  e membros da família. Cada campo guarda **origem** e **confirmação** e mantém as versões anteriores.
  Regras: dado do agricultor (áudio, texto, foto) nasce `rascunho`; dado do intermediário nasce
  conferido por ele; fala do agricultor não sobrescreve dado conferido pelo intermediário; a
  confirmação nunca rebaixa (agricultor não desfaz a conferência do intermediário). Dado extraído
  com confiança baixa leva `precisaRevisao` até o intermediário confirmar ou corrigir. A fala do
  agricultor chega aos campos por `RegistrarRelatoDoAgricultor` + porta `ExtratorDeDados` (ADR 0008).
- **Catálogo** (`dominio/src/checklist`, ADR 0014): `Requisito` (nome, nome simples, camada 1 a 4, órgão
  emissor, **link de referência obrigatório**, validade, `ativo`/`inativo`, data de revisão e revisor,
  regras de aplicabilidade) e `ModeloDeChecklist` ("Pronaf custeio — MT": agrupa requisitos, por UF e linha
  de crédito). O catálogo é global; só o administrador da instituição o altera.
- **Regras de aplicabilidade**: sobre o perfil da ficha, feito só de dados confirmados (UF, município, tipo de posse, atividades, faixa de
  área, linha de crédito). Critérios de uma regra em E; regras de um requisito em OU; sem regras, vale para
  todas as fichas do modelo.
- **`ChecklistDaFicha`**: cópia independente do catálogo, montada ao criar a ficha e ao mudar o perfil
  (só inclui requisito ativo que falta; nunca remove nem reabre). O intermediário acrescenta, dispensa
  (com motivo), reativa e altera itens; tudo vai para o histórico do checklist. Cada item tem situação
  (`pendente`, `enviado`, `conferido`, `irregular`) e observação.
- **Orientações de regularização** (`dominio/src/checklist/orientacao.ts`, #54): por requisito do
  catálogo, com finalidade, passos, documentos, serviço e canais, UF/municípios, regras de perfil e
  **fonte obrigatória**. Versões `rascunho` → `publicado` → `retirado`; publicada nunca muda (revisão abre
  versão nova) e só ela é usada. `selecionarOrientacao` fica com a mais específica para o perfil e a região;
  ausência ou conflito devolvem "sem orientação confiável" para encaminhar a uma pessoa. Guardadas pela
  mesma porta do catálogo (`RepositorioDeRequisitos`).
- **Unidades de atendimento** (`dominio/src/atendimento/unidade-de-atendimento.ts`, #55): onde resolver
  a pendência de um requisito, com municípios atendidos, endereço, contato, atendimento remoto, agendamento,
  coordenadas opcionais e **fonte obrigatória**. Situações `a-verificar` → `publicada` → `retirada`; só a
  publicada é indicada e mudar dados volta a `a-verificar`. `indicarUnidades` escolhe até 3 opções para o
  município **confirmado** da ficha (quem atende o município antes; sem nenhuma, alternativas pela
  distância em linha reta à sede municipal, porta `ReferenciaDeMunicipios`). Porta própria
  (`RepositorioDeUnidades`); busca em fonte externa pela porta `BuscaDeUnidades` (sem provedor no MVP),
  sempre como `a-verificar`. Ver `docs/integracoes/unidades-de-atendimento.md`.
- **Seed**: `catalogoInicialDeMT` transforma os 7 documentos antigos no modelo inicial de MT
  (`CarregarCatalogoInicial`, idempotente).
- **Acompanhamento** (`acompanhamento.ts`): etapa da ficha, atribuição (instituição e intermediário) e
  eventos append-only. Transições permitidas:

  ```
  em-coleta ──▶ em-validacao ──▶ novo-lead ──▶ em-conferencia ⇄ aguardando-agricultor
      ▲              │                               │
      └──────────────┘                               ▼
                                          pronto-para-proposta (checklist da ficha conferido)
  qualquer etapa ──▶ encerrado (com motivo) ──▶ em-conferencia (reabrir)
  ```

  Ficha do WhatsApp começa em `em-coleta` e só vira `novo-lead` depois da validação (#26); ficha
  criada pelo intermediário começa em `em-conferencia`.

- **Roteamento do lead** (#27, ADR 0018, `dominio/src/roteamento`): `Instituicao` é o cadastro de quem
  recebe leads (nome, tipo, municípios de MT, apelidos, pessoas citáveis e o código de convite do QR, que
  nunca muda). `decidirRoteamento` decide, nesta ordem: **convite → instituição ou pessoa citada →
  município de atuação → fila geral da UF**. Mais de uma citada: vale a única do município da ficha;
  senão, o agricultor escolhe numa pergunta numerada (`escolhaDeInstituicao`, `opcaoNaResposta`). Duas ou
  mais no município, sem citação: fila geral. O caso de uso `RotearLead` roda logo depois da validação e
  de novo a cada mensagem enquanto o lead está na fila geral; só com consentimento. `rotear` registra
  `ficha-atribuida` com `motivo` e o aviso "Seu cadastro foi para X" vai à família; `reencaminharLead`
  (motivo `reencaminhado`) é o intermediário refazendo. O município dito pelo agricultor
  (`municipioCitado`, regra sem IA) ou deduzido da localização (porta `LocalizadorDeMunicipio`, sede
  municipal mais próxima) preenche só a ficha do WhatsApp sem município, fica em `origemDoMunicipio` e
  não entra no perfil do checklist. A coordenada (`localizacao`) fica só na ficha.
- **Caixa de leads** (#17): `assumirLead` atribui a ficha a quem assume e a leva para `em-conferencia`;
  `descartarLead` a encerra com motivo. As duas ações só valem em `novo-lead`. `semResponsavelHaMaisDe`
  conta os dias desde que a ficha virou lead.
- **Ações de regularização** (#57, `ficha/acao-de-regularizacao.ts`, dentro da ficha): o que está sendo
  feito por uma pendência. Cada ação tem descrição, responsável, próximo passo, de quem depende a próxima
  providência (`instituicao`, `familia`, `orgao`, `terceiro`; aguardando órgão, é sempre o órgão), data de
  acompanhamento, órgão, protocolo e data do protocolo (os quatro últimos opcionais). Nasce para item não
  dispensado e não conferido. Transições:

  ```
  a-iniciar ──▶ em-andamento ⇄ aguardando-orgao        (a-iniciar também vai direto a aguardando-orgao)
  qualquer aberta ──▶ concluida (com justificativa) ──▶ em-andamento ou aguardando-orgao (reabrir)
  ```

  Ação e documento são **independentes**: nada na ação muda item, prontidão, etapa ou avisa a família, e
  conferir ou dispensar o item não conclui a ação. O histórico são os eventos da linha do tempo
  (`acao-criada`, `acao-alterada`, `estado-da-acao-alterado`). Só ficha de uma instituição recebe ação
  (regra dos casos de uso). `andamentoDasAcoes()` é o resumo sem texto livre.

- **Impedimentos além da documentação** (#76, `ficha/impedimento.ts`, dentro da ficha): registro do que
  alguém informou sobre o que trava o atendimento. Tipos: `documental`, `garantia-nao-informada`,
  `garantia-a-avaliar`, `garantia-insuficiente-ou-recusada`, `valor-disponivel-insuficiente`,
  `aguardando-analise` e `outro` (exige justificativa). Não existe "sem garantia" nem "aceito": ausência
  de informação é `garantia-nao-informada` ou `garantia-a-avaliar`, e a decisão é da instituição. Cada
  registro tem origem (`relato-do-produtor`, `consultor`, `retorno-da-instituicao`), estado, justificativa
  (nunca reescrita), responsável e próximo passo; vários por ficha. Transições:

  ```
  a-avaliar ⇄ ativo ──▶ resolvido | descartado ──▶ a-avaliar ou ativo (reabrir)
  a-avaliar ──▶ resolvido | descartado
  ```

  Regras de origem, só ao **afirmar** o impedimento (registrar, ir para `ativo` ou `a-avaliar`,
  inclusive reabrir): garantia insuficiente ou recusada só vale como `retorno-da-instituicao`; valor
  insuficiente relatado pelo produtor não vira `ativo`. Resolver e descartar aceitam qualquer origem,
  sempre com justificativa, e a origem fica no fechamento e no histórico. Toda mudança de estado diz a
  origem. Impedimento e documento são **independentes**:
  nada no impedimento muda item, prontidão, etapa ou avisa a família, e conferir documentos não resolve
  impedimento. O histórico são os eventos da linha do tempo (`impedimento-registrado`,
  `impedimento-alterado`, `estado-do-impedimento-alterado`), append-only: o fechamento atual fica no
  registro, e os anteriores e a avaliação original permanecem nos eventos. Permissão como a das ações
  (ficha de uma instituição; casos de uso em `casos-de-uso/impedimentos.ts`).
  `resumoDeImpedimentos()` junta `situacaoDoChecklist()` e `atendimentoImpedido` (há impedimento `ativo`)
  sem texto livre nem pessoas, para uso futuro pelo bot.

- **Avaliação ambiental por imóvel** (#85, `ficha/avaliacao-ambiental.ts`, dentro da ficha): uma
  `AvaliacaoAmbiental` por imóvel (referência textual `descricao` e `identificador` opcional; o mesmo
  imóvel não é avaliado duas vezes), com `registros` append-only: cada registro é uma versão de uma
  verificação (`escopo` + `descricaoDoEscopo` no escopo `outro`) com `origem`, `fonte` e situação dela,
  `consultadoEm`, `alcance`, `resultado`, `motivo`, `limitacao`, `evidencias`, `acaoId` e
  `proximaProvidencia`. Regras: `sem-pendencia-identificada` exige fonte `disponivel`, ao menos uma
  evidência e origem que não seja só `relato-do-produtor`; sem conclusão ou com fonte indisponível ou
  desatualizada o motivo é obrigatório; fora do alcance `imovel` a limitação é obrigatória; data no futuro é
  recusada. Evidência é item do checklist desta ficha ou referência interna (link é recusado); `acaoId`
  precisa ser uma ação (#57) desta ficha. `resumoDasAvaliacoesAmbientais()` mostra, por verificação, a
  versão atual, se `precisaNovaVerificacao` e a `ultimaConclusiva` anterior como histórico, sem campo
  agregado de regularidade. Avaliação e documento são **independentes**. O histórico mora na própria
  avaliação (não gera eventos na linha do tempo nesta entrega). Permissão como a das ações (casos de uso em
  `casos-de-uso/avaliacoes-ambientais.ts`).

- **Regra "um passo por vez"**: `proximoPasso()` = primeiro item `irregular` do checklist da ficha; se não
  houver, primeiro `pendente`, na ordem das camadas. Item dispensado não conta, nem no progresso.
- **Prontidão** (#19): `prontidao()` conta o que falta por situação e por camada, e `temPendencia` decide o
  filtro da fila. Pendência é item não dispensado e ainda não conferido.
- **Fila do intermediário**: fichas com irregular primeiro, depois as de menor progresso.
- **Exportação** (#22): `exportacaoDaFicha` é o único lugar que decide o que vai para o arquivo (dados
  cadastrais só quando conferidos pelo intermediário, CPF mascarado, sem histórico, transcrição ou
  anexos). O caso de uso `ExportarFicha` abre a ficha como a consulta e entrega o resultado à porta
  `GeradorDeExportacao`, com um adaptador por formato (CSV e PDF, com `pdfkit`).

## Acesso

- **`Usuario`** (`dominio/src/acesso`): intermediário ou administrador da instituição.
- **`Ator`** (`aplicacao/src/acesso.ts`): quem está logado. Todo caso de uso do painel recebe um.
- **`podeVerFicha`**: ficha de instituição → só ela; ficha sem instituição → todos, depois de virar lead.
- **`AcessoAFichas`**: abre a ficha conferindo a visibilidade e registrando a trilha de acesso.
- No HTTP, `exigirSessao` protege o escopo do painel e preenche `req.ator`. Login e webhook ficam fora
  desse escopo.

## Debug (só desenvolvimento)

A raiz de composição monta **dois** listeners Fastify no mesmo processo: a API principal (3333, painel e
webhook) e, só com o debug ligado, o listener de debug (`127.0.0.1:DEBUG_PORTA`, padrão 3334), com as mesmas
dependências. As rotas `/debug/*` existem só no segundo (ADR 0011).

## Decisões

Ver [`docs/adr/`](../adr/). Mudanças nas regras acima exigem um novo ADR.
