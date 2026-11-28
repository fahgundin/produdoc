# Painel de debug (só desenvolvimento)

Ferramenta para **desenvolvedores** testarem a ligação entre as frentes: WhatsApp → API → ficha da
família → painel do intermediário → resposta ao produtor. Sem mensagens reais, só com dados fictícios.
Pedido na #32; decisão na [ADR 0007](adr/0007-painel-de-debug.md).

> Não é console de operação. Não existe em produção.

## Como rodar

```bash
# .env
DEBUG_PAINEL=sim
# DEBUG_TOKEN=...   # só se precisar acessar de outra máquina (ver "Acesso")

pnpm dev
```

- Painel de debug: <http://127.0.0.1:5174>
- Painel do intermediário: <http://localhost:5173> (logins de demonstração no README)

Se o debug estiver desligado na API, a tela avisa como ligar.

## Quando ele liga

Só com **as três** condições (`configDoDebug`, em `apps/api/src/composicao.ts`):

| Condição                             | Por quê                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| `DEBUG_PAINEL=sim`                   | desligado por padrão                                                               |
| `NODE_ENV` diferente de `production` | em produção as rotas `/debug` **não são registradas**, mesmo pedindo (o log avisa) |
| `DADOS_FICTICIOS` ligado             | a conversa simulada só pode envolver famílias fictícias                            |

Com o debug ligado, o mensageiro e o transcritor da API inteira (inclusive do webhook e do painel) são
trocados pelos de desenvolvimento: **nada é enviado de verdade**, e as respostas aparecem na conversa
simulada. Com `DATABASE_URL`, a persistência é o PostgreSQL de verdade, e o painel mostra isso como `real`.

## Acesso

- **Sem `DEBUG_TOKEN`:** só pela máquina local (`127.0.0.1`/`::1`). O painel de debug escuta só em `127.0.0.1`.
- **Com `DEBUG_TOKEN`** (ambiente compartilhado de desenvolvimento): toda chamada `/debug/*` exige o
  cabeçalho `x-debug-token`, inclusive da máquina local. O painel de debug não envia esse cabeçalho:
  use `curl` ou coloque um proxy na frente.
- **Login de intermediário não dá acesso ao debug.** Os dois acessos são independentes.

## O que dá para fazer

| Área                | O que mostra / faz                                                                                                                                                                                                                                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Adaptadores**     | cada porta com o adaptador ligado e o tipo: `real`, `simulado`, `nao-configurado` ou `erro`. "Verificar conexões agora" testa de verdade os que sabem se verificar (persistência, sessões, cifrador, base de embargos do Ibama) e guarda hora e resultado. **Configurado não é o mesmo que funcionando:** sem verificação, aparece "Nunca verificado". |
| **Simular falhas**  | falha no envio de mensagem; transcrição indisponível                                                                                                                                                                                                                                                                                                   |
| **Conversa**        | escolher uma família fictícia ou um produtor novo, e mandar texto ou "áudio" (o texto digitado vira o que a transcrição devolveria)                                                                                                                                                                                                                    |
| **Ficha vinculada** | etapa, próximo passo, instituição e link para abrir a ficha no painel do intermediário (`?ficha=<id>`)                                                                                                                                                                                                                                                 |
| **Execuções**       | correlação, etapas (`fichas.salvar`, `mensageiro.enviarTexto`...), duração, resultado e erro                                                                                                                                                                                                                                                           |

A mensagem simulada vira um payload no formato da Meta e passa pela **mesma** função do webhook real
(`processarWebhook`). As ações do intermediário passam pelos **mesmos** casos de uso do painel. Não há
regra de negócio duplicada no debug.

## Cenários reproduzíveis

| Cenário                      | O que acontece                                                                       | O que conferir                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Primeiro contato             | um telefone livre da faixa `55 65 99999-0900..0999` manda "oi"                       | `acao: ficha-criada`, ficha com origem `whatsapp` em `em-coleta`, boas-vindas na conversa |
| Produtor conhecido           | a família fictícia `demo-1` pergunta o que falta                                     | `acao: proximo-passo-enviado`, resposta com o próximo documento                           |
| Pedido de ajuda              | `demo-1` diz "não entendi, preciso de ajuda"                                         | `acao: encaminhado-para-humano`                                                           |
| Mudança do próximo documento | o "intermediário" confere o próximo documento da `demo-1` pelo caso de uso do painel | o próximo passo muda, e o produtor recebe a mensagem nova                                 |

Para o fluxo completo: rode "Produtor conhecido", abra a ficha no painel (entre com
`tecnica@cooperativa-exemplo.org`), rode "Mudança do próximo documento" e veja a resposta chegar na conversa.

Reiniciar a API volta as fichas `demo-*` ao estado inicial e limpa conversas e execuções.

## Como ler o diagnóstico

- **Execução ✔ com etapas ✔:** o fluxo inteiro funcionou.
- **Execução ✖ com `mensageiro.enviarTexto` ✖:** a ficha foi gravada, mas a resposta não saiu. Com a
  falha simulada, isso é esperado. O webhook real continua respondendo 200 e segue com as próximas
  mensagens, para a Meta não reenviar o lote inteiro.
- **Execução ✖ com `transcritor.transcrever` ✖:** o áudio não foi entendido, e o produtor **não recebe
  resposta** hoje. Mensagens de texto continuam funcionando. O que dizer ao produtor nesse caso é
  decisão de produto (#10).
- **Adaptador `erro`:** a última verificação falhou. O detalhe é cortado em 120 caracteres para não
  expor a conexão.

## Privacidade

- As etapas registram só o **nome da operação**, a duração e o erro, nunca argumentos (telefone, CPF,
  falas). Sequências longas de dígitos são trocadas por `***` nos erros.
- O conteúdo das conversas só existe porque o debug exige os dados fictícios. Fica em memória e some ao
  reiniciar.
- Nas ações simuladas do intermediário, a trilha de acesso registra o autor `debug-desenvolvedor`.

## Limitações (primeira entrega)

- Só texto e "áudio" simulado por texto. Fotos, extração por áudio (#11), validação por IA (#26) e
  roteamento (#27) entram no debug quando essas issues forem entregues.
- Não há adaptador real de WhatsApp (Evolution API, #8) nem de transcrição (#10) para verificar: aparecem como `simulado`.
- Conversas e execuções ficam só em memória (últimas 50 execuções).
