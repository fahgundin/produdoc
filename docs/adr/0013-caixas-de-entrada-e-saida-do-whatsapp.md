# ADR 0013: Caixas de entrada e de saída do WhatsApp

**Status:** aceita (2026-11-28)

## Contexto

O webhook respondia 200 antes de atender e guardava em memória a fila e os ids já vistos (ADR 0009).
Uma falha de banco ou de envio **perdia a mensagem**: a Evolution API não reenvia depois de um 200 e
sobra uma linha de log. Reiniciar a API perdia a fila e a lista de ids, e uma resposta que falhou nunca
era reenviada (issue #47).

## Decisão

1. **Caixa de entrada** (`CaixaDeEntrada`, tabela `entradas_do_whatsapp`). O webhook grava a mensagem
   **antes** de responder 200, com chave `instância:key.id` (idempotente, atômica no banco). Se não
   conseguir gravar, responde **500**: a Evolution reenvia (até 10 vezes, com espera crescente;
   `docs/integracoes/whatsapp.md`). Reentrega da mesma mensagem, inclusive ao mesmo tempo, não cria
   outra ficha nem outra resposta.
2. **Estados:** `recebida`, `em-processamento`, `concluida`, `falhou` e `esgotada`, com número de
   tentativas, próxima tentativa e **só o tipo do erro** (nunca a mensagem do driver, que pode trazer
   telefone ou trecho da fala). Ao concluir, o **conteúdo da mensagem é apagado** da caixa: ele já está na
   ficha.
3. **Novas tentativas:** `ProcessarEntrada` reivindica a entrada (atômico), atende e conclui. Falha
   agenda a próxima tentativa com espera que dobra (`ENTRADA_INTERVALO_SEGUNDOS`, padrão 30 s, teto de
   30 min) até `ENTRADA_MAX_TENTATIVAS` (padrão 5). Depois disso fica `esgotada`: **continua guardada com a
   mensagem**, listável e reabrível por quem opera o banco (item 8). Nada some em silêncio.
4. **Recuperação após reinício:** entrada em `em-processamento` há mais que `ENTRADA_TRAVA_SEGUNDOS`
   (padrão 300) volta para `recebida`, ou vai para `esgotada` se já gastou as tentativas (evita laço
   quando a mensagem derruba o processo). Um worker (`ENTRADA_VARREDURA_SEGUNDOS`, padrão 30) roda a
   recuperação e as novas tentativas, uma mensagem por vez, com falhas independentes. Em duas instâncias
   da API, o `update ... where estado` decide quem leva cada entrada.
5. **Caixa de saída** (`CaixaDeSaida`, tabela `respostas_do_whatsapp`). Cada resposta ao agricultor
   é gravada como intenção antes do envio, com chave `<id da mensagem>:resposta:<n>` (n pela ordem no
   atendimento). Se o envio falha, a intenção fica `pendente` e a varredura **só reenvia a resposta**,
   sem refazer o atendimento. Só resposta enviada entra na linha do tempo da ficha. Refazer um
   atendimento depois de uma falha reaproveita as mesmas chaves e não duplica resposta. Mensagem sem `id`
   (painel de debug) envia direto, sem caixa.
6. **Garantia de entrega: pelo menos uma vez, não exatamente uma.** Se o provedor aceitou o envio mas a
   confirmação se perdeu (timeout, queda da API), a resposta volta a `pendente` e pode chegar duas vezes.
   O Evolution não oferece confirmação idempotente de envio; preferimos repetir a perder uma resposta.
7. **Interrupção entre gravar a mensagem e agendar a resposta:** na nova tentativa, a ficha já tem a
   mensagem (não se registra de novo) e não há intenção de resposta; o atendimento manda o **próximo
   passo** da ficha. O texto exato da primeira resposta (ex.: "vou chamar uma pessoa") pode ser trocado
   por esse. Aceito: a janela é de milissegundos.
8. **Recuperação operacional.** `esgotadas()` e `reabrir()` estão nas portas; hoje não há rota nem tela.
   Quem tem acesso ao banco consulta e reabre com SQL (`docs/integracoes/whatsapp.md`). Uma tela de
   operação fica para uma issue própria.
9. **Sem mudança de contrato público**, exceto o webhook poder responder 500 (contrato 2.7.0,
   compatível). Portas novas: `CaixaDeEntrada` e `CaixaDeSaida`, com adaptadores em memória (padrão sem
   `DATABASE_URL`) e PostgreSQL (migration `0002_caixas_do_whatsapp`), ambos na mesma bateria de testes.

## Consequências

- Sem `DATABASE_URL`, as caixas ficam em memória e **a garantia vale só enquanto a API não reinicia**.
  Para ter a garantia completa, usar PostgreSQL.
- O mensagem recebida fica no banco até ser concluída (texto e áudio-referência). Entrada esgotada
  mantém o conteúdo para recuperação: tratar como dado pessoal (acesso restrito).
- A fila serial do webhook continua em memória, mas só como atalho: o que importa está na caixa e o
  worker recupera o resto.
- Mídia (#42) usa a mesma caixa: o download acontece no atendimento, dentro da tentativa.
