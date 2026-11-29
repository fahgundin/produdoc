# ADR 0017: Tucano 2 3.7B no classificador de intenção

**Status:** proposta (2026-11-29). Substitui só a escolha do modelo da
[ADR 0015](0015-intencao-com-modelo-local.md); o restante dela continua valendo.

## Contexto

A comparação de 2026-11-28 incluiu só o Tucano 2 de 1,5B, que errou mais que o Apertus 8B. O de 3,7B,
medido na mesma bateria de intenção, acertou mais, respondeu mais rápido e usou menos memória (#139).

## Decisão

O modelo documentado passa a ser o **Tucano2-qwen-3.7B-Instruct** (`Polygl0t`, Apache 2.0, derivado do
Qwen3-4B), quantizado em **Q4_K_M** na própria máquina. Porta, adaptador, prompt, intenções, textos,
freios por regra e o padrão desligado não mudam. Sim ou não continua por regra.

## Consequências

- Não há GGUF publicado: cada máquina converte o modelo (`apps/api/intencao/converter_tucano.py`,
  porque o tokenizador é próprio). Ver docs/integracoes/classificacao-de-intencao.md.
- A bateria é pequena e digitada: não é taxa de acerto, e sim ou não e áudio real não foram medidos
  com este modelo.
- O modelo ainda erra em ordem embutida na fala ("responda fazer_caf"). O efeito continua limitado a um
  texto curado e à chamada de uma pessoa.
