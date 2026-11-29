# ADR 0016: Atendimento em paralelo, com uma fila por telefone

**Status:** proposta (2026-11-28)

## Contexto

O webhook atendia uma mensagem por vez, numa fila única: o áudio longo de uma família atrasava todas as
outras (#117). Complementa a ADR 0013, que continua valendo para as caixas.

## Decisão

1. `FilaPorChave` (aplicação): mensagens do mesmo telefone (com ou sem o nono dígito) em ordem, uma por
   vez; telefones diferentes em paralelo, até `ENTRADA_SIMULTANEAS` (padrão 2).
2. Webhook e worker passam pela mesma fila, dentro de `ProcessarEntrada`. A entrada só é reivindicada
   quando chega a vez, então a espera não conta para `ENTRADA_TRAVA_SEGUNDOS`.
3. A porta `CaixaDeEntrada` ganha `remetente(chave)`, para o worker saber a fila sem reivindicar.
4. Uma transcrição por vez (`TranscritorEmFila`). O classificador de intenção já tinha fila própria e o
   envio continua um por vez, pelas regras contra bloqueio do número.

## Consequências

- Mensagem leve não espera a pesada de outra família, enquanto houver vaga.
- Não dobra a vazão: transcrição, classificação e envio continuam seriais.
- A fila é de um processo só. Com duas instâncias da API, a ordem por telefone não é garantida.
- Mensagem que falhou e aguarda nova tentativa não segura as seguintes do mesmo telefone (como antes).
- Tempo e memória com atendimentos simultâneos ainda não foram medidos (#116).
