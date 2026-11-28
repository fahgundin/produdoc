# ADR 0015: Intenção do agricultor com modelo local, lista fechada e texto curado

**Status:** proposta (2026-11-28)

## Contexto

Quem escreve ou fala do próprio jeito caía sempre no "próximo passo", porque só regras por palavra
interpretavam a mensagem (#101). A fala é dado pessoal e o consentimento atual não cobre envio do texto
a outra empresa. A pesquisa recomenda: regras fixas decidem o que falta, a IA só entende.

## Decisão

1. **Porta `ClassificadorDeIntencao`**: devolve `consultar-caf`, `fazer-caf`, `consultar-car`,
   `fazer-car`, `ajuda` ou nada. Não escreve texto e não altera dados.
2. **Adaptador local**: `llama-cpp-python` num processo Python que fica de pé (`apps/api/intencao`).
   Modelo: **Apertus 8B Instruct 2509**, quantização **Q4_K_M feita pela comunidade**
   (`bartowski/swiss-ai_Apertus-8B-Instruct-2509-GGUF`), cerca de 5 GB, licença Apache 2.0. Não é o
   Apertus 1.5. Saída restrita por esquema JSON, temperatura 0.
3. **Freios por regra**: só depois do consentimento; falas com menos de 3 palavras não vão ao modelo;
   intenção de CAF ou CAR só vale se a fala citar o assunto.
4. **Efeito**: resposta de `textos.ts` dizendo o que foi entendido e destaque para uma pessoa. A revisão
   humana é **posterior** à resposta automática; `AGENTS.md` (seção 1) registra essa exceção.
5. **Desligado por padrão** (`CLASSIFICADOR_PYTHON` e `CLASSIFICADOR_MODELO`). Falha ou demora: o
   atendimento segue como sem o classificador.

## Consequências

- Cerca de 2 a 3 s por fala num notebook de 6 núcleos sem GPU, e uns 10 s na primeira (o processo
  reaproveita as instruções já lidas); usa cerca de
  5 GB de RAM junto com o Whisper. As mensagens do webhook são atendidas em fila.
- Qualidade medida só numa bateria pequena (docs/integracoes/classificacao-de-intencao.md).
- Menu com número ou frase (#91) fica para depois.
