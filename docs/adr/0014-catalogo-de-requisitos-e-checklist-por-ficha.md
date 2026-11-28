# 0014 — Catálogo cadastrável de requisitos e checklist próprio de cada ficha (contrato 3.0.0)

**Status:** aceita (2026-11-28)

## Contexto

Os 7 documentos do MVP estavam fixos no código (`TIPOS_DE_DOCUMENTO`) e valiam igualmente para toda
ficha. Mas as exigências mudam de família para família (posse, atividade, região, linha de crédito) e de
UF para UF, e mudam com o tempo. O time decidiu (#5) que as regulamentações precisam ser cadastradas, com
fonte, data de revisão e responsável (fricção 10 da pesquisa: manter as regras atualizadas).

## Decisão

- **Domínio** (`packages/dominio/src/checklist`):
  - `Requisito`: nome, nome simples (como o agricultor lê), descrição, camada (1 a 4), órgão emissor,
    **link de referência obrigatório**, validade em dias, situação `ativo`/`inativo`, data de revisão e
    quem revisou, e **regras de aplicabilidade**.
  - `RegraDeAplicabilidade` sobre o `PerfilDaFicha` (UF, município, tipo de posse, atividades, faixa de
    área, linha de crédito): critérios de uma regra em E, regras de um requisito em OU, sem regras vale
    para todas as fichas do modelo. Critério sem dado no perfil não vale.
  - `ModeloDeChecklist` ("Pronaf custeio — MT"): agrupa requisitos, por UF e, opcionalmente, linha de
    crédito. `escolherModelo` prefere o da linha da ficha e cai no geral da UF.
  - `ChecklistDaFicha`, dentro da `FichaFamilia`: **cópia independente** do catálogo, com itens
    acrescentados, dispensados (com motivo), alterados e **histórico** append-only. `proximoPasso()` e
    `progresso()` passam a usar só os itens não dispensados dela.
  - Seed (`catalogoInicialDeMT`): os 7 documentos antigos viram requisitos e o modelo inicial de MT.
- **Aplicação**: porta `RepositorioDeRequisitos` (requisitos e modelos), `MontadorDeChecklist` (usado ao
  criar ficha, ao receber o primeiro contato pelo WhatsApp e ao mudar o perfil), casos de uso de cadastro
  do catálogo e de ajuste do checklist da ficha. **O catálogo é global**: só o administrador da
  instituição o altera; qualquer intermediário o lê. O checklist de uma ficha respeita a visibilidade por
  instituição da ADR 0005.
- **Montar nunca remove nem reabre**: só inclui o que falta e está ativo. Mudar o catálogo depois não
  altera fichas existentes; só uma ação explícita (`POST /fichas/{id}/checklist/montagem`) completa o
  checklist com o catálogo de hoje.
- **Persistência**: o checklist vai dentro do documento JSONB da ficha. Catálogo em duas tabelas novas
  (migration `0003`), no mesmo desenho da ADR 0006, com a mesma bateria de testes de contrato.
- **Contrato 3.0.0 (incompatível)**: `FichaDetalhe.documentos` vira `FichaDetalhe.checklist` (itens com
  `id`, nomes, camada, link, validade, `dispensa`, e `historico`); `proximoPasso` passa a ser um item
  do checklist (`id` no lugar de `tipo`); `TipoDeDocumento` e `Documento` saem; a rota de situação passa
  a `PUT /fichas/{id}/documentos/{itemId}` (mesmo caminho, o segundo trecho agora é o id do item).
  `linhaDeCredito` entra como dado cadastral (perfil da ficha).

## Consequências

- O painel foi ajustado só no necessário para compilar e mostrar o checklist; as telas de catálogo e de
  ajuste do checklist são da #25.
- Fichas gravadas no PostgreSQL antes desta mudança ficam sem checklist (o campo antigo `documentos` é
  ignorado ao restaurar); só havia dados fictícios. Reiniciar a API regrava as fichas `demo-*`.
- Rascunho de áudio ou texto não entra no perfil: o checklist só muda com dado confirmado (pelo
  intermediário, ao informar ou conferir, ou pelo agricultor). A `linhaDeCredito` não é extraída da fala.
- Mudar o perfil não retira item que deixou de valer (pode ser dispensado à mão); evita apagar trabalho.
- Os nomes simples e os links do seed são conteúdo curado e precisam de revisão humana. O `nomeSimples`
  passa a ser editável pelo catálogo (e pelo item avulso) sem passar por PR.
- Ficha sem itens no checklist (UF sem modelo ou tudo dispensado) tem progresso 0, não pode ficar pronta
  para proposta, e a mensagem ao agricultor não afirma que os documentos estão em dia.
