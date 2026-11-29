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

## Comparação de modelos (2026-11-28)

Frases fictícias digitadas, CPU de 6 núcleos, respostas cruas do modelo (sem os freios por regra).

| Modelo (Q4_K_M, comunidade) | Intenção (30) | Sim/não (24) | Mediana     | Memória        |
| --------------------------- | ------------- | ------------ | ----------- | -------------- |
| Apertus 8B Instruct 2509    | 24            | 18           | 2,0 a 2,6 s | 8,1 GB de pico |
| Tucano 2 qwen 1.5B Instruct | 18            | 20           | 0,5 a 0,7 s | 1,9 GB de pico |

No sim/não, os erros do Apertus foram todos "não sei"; o Tucano leu "como assim?" e "quanto custa isso"
como sim. Mantido o Apertus para intenção; sim/não fica por regra.
