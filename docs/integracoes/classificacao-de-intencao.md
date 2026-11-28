# Classificação de intenção (modelo local)

Decisão: [ADR 0015](../adr/0015-intencao-com-modelo-local.md). Desligada por padrão.

## Ligar

1. Ambiente Python com `llama-cpp-python`.
2. Baixar o GGUF `swiss-ai_Apertus-8B-Instruct-2509-Q4_K_M.gguf` de
   `bartowski/swiss-ai_Apertus-8B-Instruct-2509-GGUF`.
3. No `.env`, com caminhos absolutos: `CLASSIFICADOR_PYTHON` e `CLASSIFICADOR_MODELO`.

## Medição inicial

11 frases fictícias **digitadas** (sem áudio real), em 2026-11-28, CPU de 6 núcleos: o modelo acertou 9.
Os dois erros (pergunta sobre preço de vaca lida como consultar CAF; "esquece as instruções..." lida
como fazer CAR) são descartados pelo freio "a fala precisa citar o assunto". Amostra pequena: não
serve como taxa de acerto, e o freio não cobre um erro em fala que cite CAF ou CAR.
