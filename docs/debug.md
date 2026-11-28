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
# DEBUG_PERMITIR_BANCO=sim   # só se usar DATABASE_URL (o debug só mexe em fichas fictícias)

pnpm dev
```

- Painel de debug: <http://127.0.0.1:5174>
- API de debug: `127.0.0.1:3334` (`DEBUG_PORTA`), só em loopback. O app de debug acessa por proxy (`/api/*`).
- Painel do intermediário: <http://localhost:5173> (logins de demonstração no README). **Ele não alcança o
  debug**: o proxy dele aponta só para a API principal (3333).

Se o debug estiver desligado na API, a tela avisa como ligar.

## Quando ele liga

Só com **todas** as condições (`configDoDebug`, em `apps/api/src/composicao.ts`):

| Condição                                                        | Por quê                                                                                                                                 |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `DEBUG_PAINEL=sim`                                              | desligado por padrão                                                                                                                    |
| `NODE_ENV` igual a `development` ou `test` (lista de permissão) | ausente ou qualquer outro valor desliga; `pnpm dev` já define `development`; `pnpm start` também lê o `.env`, onde se define `NODE_ENV` |
| `DADOS_FICTICIOS` ligado                                        | a conversa simulada só pode envolver famílias fictícias                                                                                 |
| sem `DATABASE_URL`, **ou** `DEBUG_PERMITIR_BANCO=sim`           | banco compartilhado só entra com consentimento explícito (e mesmo assim só fichas fictícias, ver abaixo)                                |

Com o debug ligado, o mensageiro e o transcritor da API inteira (inclusive do webhook e do painel) são
trocados pelos de desenvolvimento: **nada é enviado de verdade**, e as respostas aparecem na conversa
simulada. Com `DATABASE_URL` (e `DEBUG_PERMITIR_BANCO=sim`), a persistência é o PostgreSQL de verdade, e o
painel mostra isso como `real`.

## O que é "fictício"

Definição única em `apps/api/src/dados-ficticios.ts`: fichas `demo-*`, os telefones delas e a faixa
`55 65 99999-0900..0999` (produtores simulados). O debug **só lista, lê e altera** isso:

- `GET /debug/familias` não devolve outras fichas;
- `POST /debug/mensagens` e `GET /debug/conversas/:telefone` fora da faixa respondem 403 `DEBUG_SO_FICTICIO`;
- **Risco conhecido da faixa:** não existe faixa de celular reservada à ficção. `65 99999-0900..0999` são
  números válidos do DDD 65 e, com `DEBUG_PERMITIR_BANCO=sim` num banco compartilhado, uma ficha real
  cadastrada com um desses números passaria a ser tratada como fictícia (apareceria em `/debug/familias`,
  poderia ser alterada pelo debug e teria a fala guardada em `Conversas`). A chance é baixa; por isso o
  banco só entra com consentimento explícito. Não cadastre fichas reais nessa faixa;
- o mensageiro de desenvolvimento **não guarda** mensagens de telefones fora da faixa (por exemplo, de
  um webhook real que chegue com o debug ligado).

## Acesso

As rotas `/debug/*` **não existem na API principal** (3333, a que o proxy do painel do intermediário
alcança): quem pede `/debug/*` lá recebe 404. Elas são servidas por um **segundo listener** do mesmo
processo (mesmos casos de uso, mesmo rastreador), escutando **só em `127.0.0.1`**, na porta `DEBUG_PORTA`
(padrão 3334). Decisão na [ADR 0011](adr/0011-debug-em-porta-propria.md). Consequências:

- o proxy do painel (`apps/painel`) e o `vite --host` dele não chegam ao debug, mesmo com `Host: localhost`;
- o proxy do **app de debug** chega à porta de debug, então ele recusa (403) quem não vier de loopback,
  mesmo com `vite --host` (`apps/debug/src/guarda-loopback.ts`). Mesmo assim, não use `--host` nele;
- `DEBUG_PORTA` inválida (fora de 1 a 65535) ou igual à `PORTA` da API desliga o debug, e o log diz o motivo.

Dentro do listener de debug, as checagens valem **sempre** e juntas (403 `DEBUG_RESTRITO`):

- **Checagens locais** (com ou sem `DEBUG_TOKEN`):
  1. IP de origem `127.0.0.1`/`::1`;
  2. cabeçalho `Host` em `localhost`, `127.0.0.1` ou `[::1]` (sem diferenciar maiúsculas), sem porta ou com a
     `DEBUG_PORTA` (contra DNS rebinding);
  3. sem `x-forwarded-for`, `x-forwarded-host` nem `forwarded` (defesa em profundidade: um proxy no meio
     não vira "máquina local").
- **Com `DEBUG_TOKEN`**, além das checagens locais, toda chamada exige `x-debug-token` (o token é um fator a
  mais, não uma alternativa: `Host` ou IP não local continuam recusados). O
  `vite.config.ts` do app de debug lê o `DEBUG_TOKEN` do `.env` e o injeta no proxy (o token não chega ao
  navegador). O listener continua em `127.0.0.1`: o token não abre acesso pela rede.
- **Com ou sem token**, rotas que mudam estado (POST/PUT) exigem o cabeçalho `x-produdoc-debug: 1` (o app de
  debug envia) ou `Origin` do app de debug (`localhost`/`127.0.0.1` na porta 5174), contra CSRF. Isso vale
  também com token, porque o proxy do app de debug injeta o token em toda requisição: sem a regra, uma
  página qualquer no navegador do desenvolvedor conseguiria executar um cenário. `Origin: null` é recusado.
- **Login de intermediário não dá acesso ao debug.** Os dois acessos são independentes.

## O que dá para fazer

| Área                | O que mostra / faz                                                                                                                                                                                                                                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Adaptadores**     | cada porta com o adaptador ligado e o tipo: `real`, `simulado`, `nao-configurado` ou `erro`. "Verificar conexões agora" testa de verdade os que sabem se verificar (persistência, sessões, cifrador, base de embargos do Ibama) e guarda hora e resultado. **Configurado não é o mesmo que funcionando:** sem verificação, aparece "Nunca verificado". |
| **Simular falhas**  | falha no envio de mensagem; transcrição indisponível                                                                                                                                                                                                                                                                                                   |
| **Conversa**        | escolher uma família fictícia ou um produtor novo, e mandar texto ou "áudio" (o texto digitado vira o que a transcrição devolveria)                                                                                                                                                                                                                    |
| **Ficha vinculada** | etapa, próximo passo, instituição e link para abrir a ficha no painel do intermediário (`?ficha=<id>`)                                                                                                                                                                                                                                                 |
| **Execuções**       | correlação, etapas (`fichas.salvar`, `mensageiro.enviarTexto`...), duração, resultado e erro                                                                                                                                                                                                                                                           |

A mensagem simulada vira um payload no formato da Evolution e passa pela **mesma** função do webhook real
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
  mensagens, para a Evolution não reenviar (risco registrado em `DECISOES.md`: uma queda do banco
  perde a mensagem; o log avisa cada mensagem perdida).
- **Execução ✖ com `transcritor.transcrever` ✖:** o áudio não foi entendido, e o produtor **não recebe
  resposta** hoje. Mensagens de texto continuam funcionando. O que dizer ao produtor nesse caso é
  decisão de produto (#10).
- **Adaptador `erro`:** a última verificação falhou. O detalhe passa por saneamento (URL de conexão, usuário,
  senha, host e IP viram `[url]`, `[host]`, `[ip]`) e é cortado em 120 caracteres.

## Privacidade

- As etapas registram só o **nome da operação**, a duração e o erro, nunca argumentos (telefone, CPF,
  falas). Sequências longas de dígitos são trocadas por `***` nos erros.
- O saneamento (`apps/api/src/privacidade.ts`) preserva datas ISO, horários e identificadores com ponto
  (`public.fichas`) e remove `user=`, `password=`, `host=`, `dbname=` de strings de conexão chave=valor.
- Os logs do webhook trazem só `acao`, `fichaId` e, nas falhas, nome, código e mensagem sanitizada do erro:
  nunca a fala do produtor nem o `detail` do PostgreSQL.
- Horários vêm da porta `Relogio`; a correlação de cada mensagem vem da execução corrente (não de índice).
- O conteúdo das conversas só existe porque o debug exige os dados fictícios. Fica em memória e some ao
  reiniciar.
- Nas ações simuladas do intermediário, a trilha de acesso registra o autor `debug-desenvolvedor`.

## Limitações (primeira entrega)

- Só texto e "áudio" simulado por texto. Fotos, extração por áudio (#11), validação por IA (#26) e
  roteamento (#27) entram no debug quando essas issues forem entregues.
- Não há adaptador real de WhatsApp (Evolution API, #8) nem de transcrição (#10) para verificar: aparecem como `simulado`.
- Conversas e execuções ficam só em memória (últimas 50 execuções e 500 mensagens).
