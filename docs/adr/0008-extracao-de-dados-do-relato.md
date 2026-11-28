# ADR 0008: Extração de dados do relato do agricultor

**Status:** aceita (2026-11-28)

## Contexto

O agricultor conta por áudio ou texto o que tem (área, posse, atividades, família) e o intermediário
não deve ter de ouvir e digitar tudo (issue #11). O texto vindo de áudio já passa pela porta
`Transcritor`. Falta transformar a fala em sugestões para os campos de `DadosCadastrais`, sem nunca
tratar o que foi dito como dado conferido (AGENTS.md, seção 6) e sem mandar dado pessoal a terceiros.

## Decisão

1. **Porta `ExtratorDeDados`** (`packages/aplicacao/src/portas/extrator-de-dados.ts`): recebe a fala e
   os campos ainda vazios; devolve sugestões (`campo`, `valor`, `confianca` de 0 a 1, `trecho` da fala)
   e a lista `naoSabe`. Não grava nada.
2. **Caso de uso `RegistrarRelatoDoAgricultor`**, chamado pelo atendimento do WhatsApp em toda
   mensagem que não é pedido de ajuda. Grava como `rascunho`, com origem `audio` ou `texto`. Só pede
   campos vazios; o domínio continua recusando sobrescrever campo conferido pelo intermediário (o erro
   é tratado: a sugestão é descartada e o atendimento segue). Falha do extrator nunca derruba o
   atendimento.
3. **Confiança baixa** (`LIMIAR_DE_CONFIANCA = 0.7`) grava o campo com `precisaRevisao: true`, marca
   guardada no próprio campo cadastral (domínio), exposta no contrato (`precisaRevisao`, contrato
   2.1.0). Sai quando o intermediário confirma ou corrige o campo; confirmação do agricultor não tira.
   Fichas antigas, sem a marca, valem como `false`.
4. **Dois adaptadores** atrás da mesma porta (`apps/api/src/adaptadores/saida/`):
   - `ExtratorPorRegras`: determinístico, **padrão e usado nos testes**. Expressões e listas em
     português (área em hectares por algarismo ou por extenso, posse, atividades, parentes citados
     pelo nome, comunidade, "não sei"). Valores aproximados ("uns", "mais ou menos") e falas
     contraditórias saem com confiança baixa. Não extrai renda.
   - `ExtratorComClaude`: **opcional**, só com `ANTHROPIC_API_KEY` e `EXTRACAO_COM_CLAUDE=sim` (item 8). Quando ligado, é envolvido por
     `ExtratorComReserva`: se o modelo falhar (rede, recusa, corte, JSON inválido, teto de custo), as
     regras respondem.
5. **Provedor e modelo:** Anthropic (Claude) pelo SDK oficial `@anthropic-ai/sdk`, modelo
   `claude-opus-5-5` por padrão, trocável por `ANTHROPIC_MODELO`. Saída estruturada
   (`output_config.format` com JSON Schema montado só com os campos pedidos), esforço `low`, sem
   parâmetros de amostragem. A resposta é validada de novo no adaptador (enums, faixas, campos não
   pedidos descartados); trecho que não aparece na fala derruba a confiança para 0,5 (sinal de
   invenção). Recusa do modelo é tratada como falha (cai nas regras).
6. **Prompt versionado:** `VERSAO_DO_PROMPT = 'extracao-de-dados-v2'` (a v1 foi a do primeiro PR; a
   v2 manda omitir área que não esteja em hectares), escrito no começo do prompt de sistema. Mudou o
   prompt ou o esquema, sobe a versão e este ADR é acompanhado de nova decisão em `DECISOES.md`. A
   fala entra dentro de `<fala>` e o prompt manda tratá-la como dado, não instrução.
7. **Minimização (LGPD), o que de fato vai ao provedor:** a **fala inteira** do agricultor e os
   **nomes** dos campos vazios. Números de 7 ou mais dígitos (CPF, celular, fixo) são trocados por
   `[número omitido]` antes do envio; números ditos por extenso não são cobertos. **Nomes de pessoas e
   lugares ditos na fala vão junto**: isso é inerente à extração (o campo `membros` pede nomes) e o
   adaptador não os remove. Nunca vão o CPF, o telefone nem o nome do responsável que estão na ficha,
   nem o id da ficha. Os logs de falha trazem só o tipo do erro, nunca a mensagem do provedor.
8. **Consentimento:** a fala é enviada a um terceiro (transferência internacional) e o consentimento
   registrado (#9) ainda não existe. Por isso o Claude **fica desligado** sem indicador explícito:
   só liga com `ANTHROPIC_API_KEY` **e** `EXTRACAO_COM_CLAUDE=sim`; a chave sozinha não basta. Por
   padrão valem as regras, sem rede. **Mesmo com o indicador ligado, a trava é no código:** o caso de
   uso só usa o extrator externo se a `PoliticaDeExtracaoExterna` permitir a ficha, e a política de
   demonstração só permite ficha fictícia (`ehFichaFicticia`, a mesma definição única da checagem de
   embargo). Ficha real usa só as regras e a fala nunca sai. Quando a #9 existir, a política passa a
   exigir também o consentimento da ficha. A forma da porta `ExtratorDeDados` não mudou; o extrator
   externo é um segundo extrator, escolhido por ficha.
9. **Limites de custo:** resposta até 4096 tokens (o teto não é o custo: paga-se o que se gera, e o
   `thinking` do modelo entra na conta); fala acima de 4000 caracteres não é enviada (vai para as
   regras, sem cortar em silêncio); teto de 500 chamadas por dia por processo
   (`ANTHROPIC_LIMITE_DIARIO`); timeout de 10 s e nenhuma nova tentativa (a reserva por regras cobre a
   falha, e a extração roda dentro do webhook). O teto é por processo e zera à meia-noite UTC: não
   substitui o limite de gasto da organização no console do provedor.
10. **Leitura de confiança nas regras:** negação ("não tenho 10 hectares"), terceiros ("meu vizinho
    tem 50 hectares"), intenção, compra e consumo são ignorados; passado ("criava") e frase sem verbo
    na primeira pessoa saem com confiança baixa (campo marcado `precisaRevisao`). Campo que o
    agricultor disse não saber nunca é gravado, ainda que o extrator o sugira.
11. **Gravação:** a ficha é relida depois da extração e as sugestões só entram em campo pedido e
    ainda vazio na versão mais nova, para não desfazer uma conferência feita no painel enquanto o
    provedor respondia. Controle otimista de versão no repositório fica para outra issue.

## Consequências

- Sem chave, o produto roda inteiro e determinístico; o modelo é uma melhoria, não uma dependência.
- `claude-opus-5-5` é a escolha padrão de capacidade; o custo por relato é baixo (fala curta, saída
  pequena, esforço `low`), mas um modelo menor (ex.: `claude-haiku-5-5`, bem mais barato) pode bastar:
  medir com relatos fictícios (taxa de acerto e de corte por `max_tokens`) antes de trocar, via
  `ANTHROPIC_MODELO`. O modelo escolhido tem de aceitar `effort` e `output_config.format`; um que não
  aceite devolve 400 e o fluxo cai sempre nas regras (o log só traz o tipo do erro).
- Não foi ligado o `fallbacks` do lado do servidor para recusas: a reserva por regras já cobre a falha.
- Áudio ainda não é transcrito de verdade (`TranscritorIndisponivel`): a extração de áudio passa a valer
  quando houver adaptador de transcrição; hoje funciona para texto.
- Ficam com o intermediário os campos sem sugestão e os marcados `precisaRevisao`. A devolutiva ao
  agricultor do que foi entendido pertence à issue #13.
- `trecho`, `confianca` e `naoSabe` são descartados depois da gravação (só `precisaRevisao` fica na ficha); a #26 precisará da justificativa e das falas: pendência para a #26, fora deste PR.
