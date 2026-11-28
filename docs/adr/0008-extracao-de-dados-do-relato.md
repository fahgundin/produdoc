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
   1.1.0). Sai quando o intermediário confirma ou corrige o campo; confirmação do agricultor não tira.
   Fichas antigas, sem a marca, valem como `false`.
4. **Dois adaptadores** atrás da mesma porta (`apps/api/src/adaptadores/saida/`):
   - `ExtratorPorRegras`: determinístico, **padrão e usado nos testes**. Expressões e listas em
     português (área em hectares por algarismo ou por extenso, posse, atividades, parentes citados
     pelo nome, comunidade, "não sei"). Valores aproximados ("uns", "mais ou menos") e falas
     contraditórias saem com confiança baixa. Não extrai renda.
   - `ExtratorComClaude`: **opcional**, só com `ANTHROPIC_API_KEY`. Quando ligado, é envolvido por
     `ExtratorComReserva`: se o modelo falhar (rede, recusa, corte, JSON inválido, teto de custo), as
     regras respondem.
5. **Provedor e modelo:** Anthropic (Claude) pelo SDK oficial `@anthropic-ai/sdk`, modelo
   `claude-opus-5-5` por padrão, trocável por `ANTHROPIC_MODELO`. Saída estruturada
   (`output_config.format` com JSON Schema montado só com os campos pedidos), esforço `low`, sem
   parâmetros de amostragem. A resposta é validada de novo no adaptador (enums, faixas, campos não
   pedidos descartados); trecho que não aparece na fala derruba a confiança para 0,5 (sinal de
   invenção). Recusa do modelo é tratada como falha (cai nas regras).
6. **Prompt versionado:** `VERSAO_DO_PROMPT = 'extracao-de-dados-v1'`, escrito no começo do prompt de
   sistema. Mudou o prompt ou o esquema, sobe a versão e este ADR é acompanhado de nova decisão em
   `DECISOES.md`. A fala entra dentro de `<fala>` e o prompt manda tratá-la como dado, não instrução.
7. **Minimização (LGPD):** ao provedor vão só a fala e os **nomes** dos campos vazios. Nunca CPF,
   telefone, nome do agricultor, id da ficha. Sequências de 9 ou mais dígitos na fala (CPF ou telefone
   ditos em voz alta) são trocadas por `[número omitido]` antes do envio. Os logs de falha trazem só o
   tipo do erro, nunca a mensagem do provedor.
8. **Limites de custo:** resposta até 1024 tokens; fala acima de 4000 caracteres não é enviada (vai
   para as regras, sem cortar em silêncio); teto de 500 chamadas por dia por processo
   (`ANTHROPIC_LIMITE_DIARIO`); timeout de 20 s e 1 nova tentativa no cliente. O teto é por processo e
   zera à meia-noite UTC: não substitui o limite de gasto da organização no console do provedor.

## Consequências

- Sem chave, o produto roda inteiro e determinístico; o modelo é uma melhoria, não uma dependência.
- `claude-opus-5-5` é a escolha padrão de capacidade; o custo por relato é baixo (fala curta, saída
  pequena, esforço `low`), mas um modelo menor pode bastar: medir com relatos fictícios antes de trocar,
  via `ANTHROPIC_MODELO`.
- Não foi ligado o `fallbacks` do lado do servidor para recusas: a reserva por regras já cobre a falha.
- Áudio ainda não é transcrito de verdade (`TranscritorIndisponivel`): a extração de áudio passa a valer
  quando houver adaptador de transcrição; hoje funciona para texto.
- Ficam com o intermediário os campos sem sugestão e os marcados `precisaRevisao`. A devolutiva ao
  agricultor do que foi entendido pertence à issue #13.
