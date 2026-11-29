# PROJETO.md — Escopo do produto e do MVP

> A linha central do projeto está no repositório de pesquisa
> ([`desafio3-hackathon-impacthub/PROJETO.md`](https://github.com/fahgundin/desafio3-hackathon-impacthub/blob/main/PROJETO.md)).
> Este arquivo diz **o que o código implementa**. Toda issue precisa caber aqui; mudar este escopo exige
> PR com linha em `DECISOES.md`.

## Em uma frase

Uma **ficha única da família agricultora**, alimentada por duas frentes: o **agricultor, pelo WhatsApp**
(texto e áudio, um passo por vez) e o **intermediário, por um painel** (técnico de ATER, consultor de
banco, cooperativa, órgão público ou ONG), para levar a família à **prontidão documental para o crédito**.

## Quem usa

| Ator                                                                                                | Canal               | O que precisa                                                                                              |
| --------------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------- |
| Agricultor familiar (provavelmente mais velho, pouca escolaridade, pouca intimidade com tecnologia) | WhatsApp, com áudio | Saber o **próximo passo**, mandar foto de documento, receber aviso, pedir ajuda a uma pessoa               |
| Intermediário (Empaer/ATER, sindicato, cooperativa, banco, ONG, órgão público)                      | Painel web          | Fila de famílias priorizada, ficha completa, marcar a situação de cada documento, criar ficha sem WhatsApp |

O intermediário (cooperativa de crédito, banco, ATER, ONG) é quem mais sente a dor: acompanhar o cadastro
das famílias é um processo **manual**. Retorno do representante do Sicredi (2026-11-28) que moldou o
recorte abaixo: o produto entrega ao intermediário **leads** (famílias que chegaram pelo WhatsApp) e as
**informações cadastrais** já organizadas, numa plataforma de **fichas familiares**.

## Princípios de desenho (vêm da pesquisa)

1. **O agricultor não preenche formulário longo.** O que é complexo fica com o intermediário treinado.
2. **Um passo por vez** para o agricultor; a lista completa fica no painel.
3. **Uma ficha por família**, criada pelo WhatsApp ou direto pelo painel.
4. **O bot resolve o simples e passa o resto adiante:** dúvida, medo e caso complexo vão para uma pessoa.
5. **Áudio e transcrição são rascunho**; nada vai para documento sem confirmação humana. O que foi
   extraído **volta ao agricultor** (devolutiva) para ele confirmar ou corrigir.
6. **Orientação é conteúdo curado** com fonte, nunca resposta livre de IA. IA só atrás de uma porta e com
   saída revisada por humano: transcrição e extração geram só rascunho; o agente validador do lead
   (seção abaixo) só valida e aponta. O classificador de intenção local (ADRs 0015 e 0017) só escolhe entre
   intenções fixas, que levam a texto curado e a uma pessoa.
7. **Privacidade por padrão:** CPF mascarado, cada intermediário vê só as fichas da própria instituição e
   os leads da fila geral; o lead roteado (#27) vai só para a instituição escolhida. O MVP roda só com **dados fictícios**.

## Leads e acompanhamento de cadastro

O WhatsApp foca em **áudio**: o agricultor fala e o produto **extrai os dados** da família. Ele devolve ao
agricultor o que entendeu (**devolutiva**) e só considera o dado confirmado depois da resposta dele ou da
conferência do intermediário. A ficha passa por etapas até chegar ao intermediário. O **fluxo principal**
é `em-coleta` → `em-validacao` → `novo-lead` → `em-conferencia` → `pronto-para-proposta`, com
`aguardando-agricultor` quando falta resposta dele e `encerrado` (com motivo) em qualquer etapa; o modelo
está em `docs/arquitetura/README.md`.

- **Lead:** ficha criada pelo WhatsApp que já passou da validação. Antes disso o intermediário não a vê,
  **a não ser que a família tenha pedido uma pessoa** (ajuda, pedido sobre CAF ou CAR, exclusão de
  dados): aí ela aparece na fila em qualquer etapa.
- **Agente de IA validador** (#26): antes de o lead chegar ao intermediário, confere se o cadastro está
  consistente e aponta o que falta. **Só valida e aponta:** não altera dados nem orienta o agricultor. É
  a exceção explícita à regra de não usar IA com resposta livre (ver "Fora do escopo"); a saída é sempre
  revisada por humano e a IA fica atrás de uma porta.
- **Roteamento do lead** (#27): depois da validação, o lead vai direto para a **instituição (ou
  intermediário)** certa. Ordem: **convite** (link ou QR code do intermediário), **intermediário citado**
  pelo agricultor, **localização** (áudio, texto ou localização do WhatsApp) e, por fim, a fila geral,
  visível a todas as instituições.
- **Regulamentações e checklist** (#5, #25): as regulamentações e os modelos de checklist são
  **cadastrados na plataforma**, com base nas documentações oficiais. Cada ficha tem **checklist próprio
  de pendências** (documentos e regularizações), que o intermediário ajusta.
- **Ações de regularização** (#57): para cada pendência o intermediário registra o que está sendo feito
  (descrição, responsável, próximo passo, de quem depende a próxima providência, data de acompanhamento e,
  quando houver, órgão e protocolo), com estados `a iniciar`, `em andamento`, `aguardando órgão` e
  `concluída`, e histórico na linha do tempo. Concluir exige justificativa ou evidência e **não** confere o
  documento nem declara regularidade ambiental. Só em ficha da instituição de quem registra. O andamento
  resumido sai por contrato para uso futuro pelo bot, que **ainda não conversa** sobre isso. **Não é** emissão
  de documento, integração com órgãos nem gestão genérica de projetos.
- **Impedimentos além da documentação** (#76, ampliação aprovada pelo responsável): o intermediário
  registra, por ficha, o que trava o atendimento mesmo com os documentos em ordem: documental, garantia
  não informada, garantia a avaliar, garantia insuficiente ou recusada (segundo a instituição), valor
  disponível insuficiente (segundo avaliação registrada), aguardando análise e outro (com justificativa).
  Cada registro guarda a origem da informação (relato do produtor, consultor ou retorno da instituição),
  autor e data, estado (`a avaliar`, `ativo`, `resolvido`, `descartado`), justificativa e próximo
  responsável e passo; pode haver vários ao mesmo tempo. É **só registro** do que foi informado: ausência
  de informação não vira "sem garantia", e o produto **não** decide concessão ou recusa, não calcula
  aprovação nem valor, não avalia bens e não tem score, motor de decisão nem catálogo de regras
  bancárias. Resolver ou descartar exige justificativa e mantém o registro anterior no histórico. A ficha
  mostra a prontidão documental **separada** da liberação de crédito (decisão da instituição). O resumo
  estruturado sai por contrato para uso futuro pelo bot, que **ainda não conversa** sobre isso.
- **Avaliação ambiental por imóvel** (#85, entrega aprovada pelo responsável): o intermediário registra o
  que foi verificado sobre a situação ambiental de **cada imóvel** da ficha (referência textual ou
  identificador já disponível, sem cadastro geoespacial), **separado da conferência documental**. Cada
  verificação guarda escopo (CAR apresentado, embargo do Ibama, outro), origem (relato do produtor,
  consulta automatizada, avaliação do intermediário), fonte e situação dela, data da consulta, alcance
  (imóvel, só CPF do titular, não identificado), resultado (`não verificado`, `inconclusivo`, `pendência
identificada`, `sem pendência identificada` naquela verificação), motivo, limitação, evidências por
  referência interna, ação de regularização ligada e próxima providência; nova consulta é **nova versão**
  e nunca apaga a anterior. **Não há** selo de regularidade ambiental nem conclusão jurídica, e o produto
  não cria regra ambiental nem integra com órgãos nesta entrega. Documento conferido não muda a avaliação
  e a avaliação não confere documento nem autoriza atividade. O resumo sai por contrato para o painel e
  para uso futuro pelo bot, que **ainda não conversa** sobre isso; a tela do painel fica para outra issue.
- **Locais de atendimento** (#55, ampliação pedida pelo responsável): catálogo de **unidades de
  atendimento** (órgão/instituição, serviços ligados aos requisitos, municípios atendidos, endereço,
  contato, atendimento remoto, agendamento quando conhecido e fonte), verificadas e publicadas por uma
  pessoa. Para uma pendência, o produto indica **poucas** unidades que prestam o serviço e atendem o
  município **confirmado** da ficha e, sem opção local, alternativas, com a distância **em linha reta** até
  a sede municipal quando há coordenadas (nunca distância por estrada nem tempo de viagem; sem dado, diz
  que não calculou). Busca em fonte externa só por porta, sem provedor adotado no MVP, e o que vier fica a
  verificar. **Não é** roteamento de lead (#27) nem mapa de imóvel, e não amplia o recorte de MT. O bot
  **ainda não conversa** sobre isso; telas do cadastro ficam para o painel.
- **Plataforma do intermediário:** caixa de leads (qualificar, atribuir, descartar) e ficha familiar
  completa com os dados extraídos para revisar, o checklist e a linha do tempo.
- **Exportação da ficha** (#22): o intermediário baixa a ficha em PDF ou CSV para usar no cadastro da
  instituição em vez de redigitar. É o primeiro passo do "preenchimento automático de documentos" do
  `PROJETO.md` da pesquisa. Dado cadastral só sai com valor quando **conferido pelo intermediário**; os
  demais saem como pendentes. A identificação (nome do responsável, CPF mascarado, telefone, município e
  UF) sai sempre, ao lado da situação dos documentos CPF e RG/CNH. **Não é** emissão de documento em nome
  do agricultor nem integração com sistemas de bancos ou órgãos, que seguem fora do escopo.

## MVP (o que está e vai estar no código)

Recorte: **Mato Grosso**, documentos das **camadas 1 a 4** (análise
`solucao-acompanhamento-whatsapp-painel.md` da pesquisa).

| Camada                | Documentos no MVP                      |
| --------------------- | -------------------------------------- |
| 1. Pessoais           | CPF, RG/CNH, comprovante de residência |
| 2. Enquadramento      | CAF                                    |
| 3. Terra              | um comprovante de posse/propriedade    |
| 4. Ambiental (núcleo) | CAR, consulta de embargo (Ibama)       |

Situações de cada documento: `pendente` → `enviado` → `conferido`, ou `irregular` (com observação).

O MVP roda **só com dados fictícios** (logins de demonstração no README); dado real só depois de resolver
a base legal da LGPD (ver "Perguntas em aberto").

Os documentos acima são o **modelo inicial de MT** (seed). As exigências são **cadastradas** como requisitos
(com link da norma, data de revisão e revisor, e regras de aplicabilidade pelo perfil da ficha) e agrupadas em
modelos de checklist; cada ficha tem **o seu checklist**, que o intermediário pode ajustar (ADR 0014).

### Frente 1 — WhatsApp do agricultor

- [x] Webhook da Evolution API (texto e áudio), com segredo e sem atender a mesma mensagem duas vezes
- [x] Bot pausado enquanto um técnico conversa; volta pelo botão do painel ou após 24 h (#124)
- [x] Número novo cria ficha rascunho e recebe boas-vindas + próximo passo
- [x] História contada antes do consentimento fica guardada sem ser lida e só é usada depois do SIM (#120)
- [x] Possível lead no topo da fila enquanto a história é interpretada (#125)
- [x] Número conhecido recebe o próximo passo; "ajuda", "não entendi", "medo" → encaminha para pessoa
- [x] Aviso automático quando o intermediário muda o próximo passo
- [x] Envio pela Evolution API (`WHATSAPP_MODO=evolution`), ver
      [docs/integracoes/whatsapp.md](docs/integracoes/whatsapp.md)
- [ ] Baixar a mídia recebida (áudio e foto) (#42) — áudio pronto; foto entra com a #14
- [ ] Receber foto de documento e marcar como `enviado`
- [x] Perguntar o nome completo antes dos documentos e confirmar nome e CPF com SIM ou NÃO (#89)
- [x] Menu de CAF e CAR (número ou frase) e identificação antes de chamar o técnico (#110)
- [x] Entender intenção sobre CAF e CAR com modelo local, desligado por padrão (#101)
- [x] Receber o número do CPF por texto ou áudio (sem foto) e marcar como `enviado` (#73)
- [x] Dados cadastrais extraídos do que o agricultor conta (rascunho; confiança baixa marcada para revisão; texto hoje, áudio quando houver transcrição)
- [ ] Transcrição de áudio (adaptador da porta `Transcritor`)
- [x] Coleta guiada, uma pergunta por vez, só sobre o que a família ainda não contou, com memória da história contada antes (#11, #12, #119); a pergunta em áudio fica para a #107
- [x] Devolutiva ao agricultor dos dados extraídos, para confirmar ou corrigir, e resumo em "minha ficha" (texto; áudio pendente) (#13)
- [x] Fila de atendimento humano para mensagens encaminhadas (destaque até uma pessoa responder, #21)

### Frente 2 — Painel do intermediário

- [x] Fila de fichas (irregular primeiro, depois menor progresso), filtro por UF/município
- [x] Ficha completa com documentos por camada; mudar situação (irregular pede observação)
- [x] Revisar dados cadastrais no painel, com origem, confirmação, histórico de correções e áudio quando associado ao campo (#18)
- [x] Criar ficha sem WhatsApp (API)
- [x] Catálogo de requisitos, modelos de checklist e checklist próprio de cada ficha (domínio, casos de uso, API; telas na #25)
- [x] Formulário de criação de ficha no painel, com convite opcional ao WhatsApp (só com consentimento confirmado)
- [x] Lead e acompanhamento do cadastro: etapas, atribuição à instituição e linha do tempo (domínio e API)
- [x] Dados cadastrais da família com origem e confirmação de cada campo (domínio e API)
- [x] Caixa de leads no painel: assumir, atribuir a colega, descartar com motivo e destaque de quem está sem responsável (#17)
- [x] Cadastro de regulamentações e modelos de checklist; ajustes e prévia na ficha (#5, #25)
- [x] Checklist da ficha por camada, com o órgão emissor e a referência cadastrados em cada requisito (os órgãos específicos de MT no catálogo inicial ainda precisam de revisão), prontidão documental e fila filtrada por pendência (#19)
- [x] Ações de regularização de cada pendência: responsável, próximo passo, estados, conclusão com justificativa, reabertura e histórico (#57)
- [x] Impedimentos além da documentação (garantia, valor disponível, análise pendente), com origem, estados, histórico e resumo estruturado (#76)
- [x] Avaliação ambiental por imóvel com evidências, separada da conferência documental: modelo, casos de uso, persistência e contrato (#85; tela do painel em outra issue)
- [x] Agente de IA validador do lead (#26)
- [x] Roteamento do lead (#27, ADR 0018): convite por QR, instituição ou pessoa citada (com pergunta na menção ambígua), município falado ou pela localização do WhatsApp, fila geral; motivo na linha do tempo, aviso à família e reencaminhamento pelo intermediário (domínio, casos de uso e API; telas do cadastro e do reencaminhar ficam para o painel)
- [x] Locais de atendimento das pendências: cadastro verificado de unidades, indicação pelo município confirmado com proximidade em linha reta e busca externa por porta (#55; domínio, casos de uso e API; telas e conversa do bot em outra issue)
- [x] Linha do tempo da ficha (mensagens, etapa, documento e campo) e resposta ao agricultor pelo painel
- [x] Exportar a ficha em PDF e CSV, só com os dados conferidos e com o checklist (#22)
- [x] Autenticação do intermediário e visibilidade por instituição (logins de demonstração no README)
- [x] Persistência real (PostgreSQL), com memória como alternativa de desenvolvimento

### Checagens automáticas

- [x] Consulta de embargo nos dados abertos do Ibama (porta + adaptador), acionada pelo intermediário; automática só após o consentimento (#9), ver [docs/integracoes/embargos-ibama.md](docs/integracoes/embargos-ibama.md)

### Ferramenta de desenvolvimento

- [x] Painel de debug (#32): simula conversas pelo mesmo processamento do webhook, mostra a ficha
      vinculada, o diagnóstico dos adaptadores e as execuções. **Só para desenvolvedores, nunca em produção**
      (ver `docs/debug.md`). Não é funcionalidade do produto.

## Fora do escopo do MVP

Não implementar sem decisão em `DECISOES.md`: outras UFs; camadas 5 a 7 (fiscal, sanitário, projeto de
crédito); mapa/perímetro do imóvel; emissão de documentos em nome do agricultor; integração com
sistemas de bancos ou órgãos; assistente de IA com resposta livre ao agricultor ou ao intermediário (a
única exceção é o agente validador do lead, que só valida e aponta, não altera dados nem orienta, e tem
saída revisada por humano; transcrição e extração geram só rascunho); decisão de concessão ou
recusa de crédito, score, motor de decisão, avaliação de bens e catálogo de regras bancárias (a única
exceção é o registro de impedimentos da #76, que só guarda o que foi informado e por quem, sem decidir
nada); app nativo.

## Perguntas em aberto (afetam o código)

Vindas da análise crítica da pesquisa (`analise-ideia-central-projeto.md`):

- Quais cadastros oficiais têm API ou dado aberto (Sicar, SIGEF, CAF, Ibama)? Define as checagens.
- Risco de bloqueio do número com a Evolution API (não oficial): aceitável só na demonstração; o canal
  de um piloto continua em aberto.
- LGPD: base legal, consentimento por intermediário, guarda de áudio. Condição para piloto com dado real.
- Vínculo telefone ↔ CPF com confirmação humana (celular compartilhado na família).

## Métricas que o produto deve permitir medir

Famílias com CAF válido; CAR sem pendência; embargos com saída encaminhada; tempo entre o primeiro
contato e a ficha completa; mensagens encaminhadas para pessoa.

## Apresentação institucional

A landing page estática em `landing-page/` apresenta o ProduDoc e recebe manifestações de interesse
por redirecionamento ao Google Forms indicado pelo responsável (#150). Usa a identidade visual oficial,
com demonstração ilustrativa e dados fictícios. Não coleta documentos, não depende do painel ou da API
e não promete concessão de crédito.
