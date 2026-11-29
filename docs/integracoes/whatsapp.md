# WhatsApp pela Evolution API

Spike da issue #7. Consulta feita em **2026-11-28**, sobre a Evolution API **v2.3.8**. Substitui o plano
de usar a WhatsApp Cloud API oficial.

Níveis de confiança: **[código]** lido no código-fonte da v2.3.8; **[docs]** documentação do projeto;
**[terceiros]** blogs; **[testado]** observado em instância local em 2026-11-28.

## Riscos aceitos com a escolha

- A conexão usa o protocolo do WhatsApp Web (biblioteca Baileys), não a API da Meta. Fontes de terceiros
  afirmam que isso contraria os termos do WhatsApp e pode **banir o número**. **[terceiros]** [4] [5]
  Não achamos aviso sobre banimento nos materiais do projeto que lemos.
- Usar **chip exclusivo para a demonstração**, nunca o número pessoal de alguém nem o de um parceiro.
- Só responder a quem escreveu primeiro; não fazer disparo em massa.
- A LGPD continua valendo: consentimento (#9) e apenas dados fictícios no MVP.

## Testado em 2026-11-28 **[testado]**

- A imagem oficial `v2.3.8` **não pareou** (Baileys `7.0.0-rc.9`). Pareou uma imagem própria da v2.3.8
  com o [PR #2759](https://github.com/evolution-foundation/evolution-api/pull/2759), **ainda não aceito**
  pelo projeto, no commit `d0198733da3cb133bd0c64d24fc4d1e7720696b1`. A #24 precisa gerar essa imagem.
- Celular de DDD 65 chegou **sem o nono dígito** (`55` + DDD + 8 dígitos).
- Mensagem com `addressingMode: lid` chegou com o telefone em `remoteJid` e em `remoteJidAlt`.
- Texto em `message.conversation`; voz em `message.audioMessage` (`audio/ogg; codecs=opus`, `ptt: true`).
- `getBase64FromMediaMessage` devolveu o áudio, com o salvamento de mensagens **ligado**.
- Num áudio de 2 s (a palavra "salve" repetida), o `medium` acertou e o `small` errou, ambos com
  confiança baixa: a #10 precisa de um limite de confiança e pedir para repetir.

- Foto em `message.imageMessage` (`image/jpeg`), baixada pelo mesmo endpoint.
- `sendText` com `{ "number", "text", "delay" }` para o número **sem o nono dígito** devolveu HTTP 201
  com status `PENDING`, e a mensagem chegou ao destinatário.

## Lista de números permitidos (#66)

`WHATSAPP_NUMEROS_PERMITIDOS` (separados por vírgula, com DDD, com ou sem o nono dígito) é obrigatória
com `WHATSAPP_MODO=evolution`. Mensagem de outro número é descartada sem criar ficha, e nenhum envio
sai para ele; no painel, a tentativa aparece como falha de envio. Mudar a lista exige reiniciar a API.

## Regras de envio

Para o número não se comportar como robô de disparo. Reduzem o risco, mas não o eliminam.

- Só responder a quem escreveu primeiro; avisos apenas para quem já está em atendimento.
- Nada de envio em massa.
- Nada de intervalo fixo entre mensagens: espera variável, proporcional ao tamanho do texto
  (o envio aceita `delay`).
- Fila de saída com uma mensagem por vez e limite por minuto.
- Não reenviar em laço quando um envio falha.

## Versão e licença

- Fixar a imagem `evoapicloud/evolution-api:v2.3.8` (a tag existe no Docker Hub). **Não usar `latest`.**
- As versões 2.4.0 (ainda pré-lançamento) passam a **exigir ativação de licença**. **[docs]** [2]
- Licença Apache 2.0 com condições adicionais; entre elas, o sistema deve **avisar de forma clara que usa
  a Evolution API**. **[docs]** [3]

## Serviços

API (porta 8080), PostgreSQL e Redis (recomendado). **[docs]** [1] O `docker-compose.yaml` do repositório
deles referencia uma rede externa (`dokploy-network`): escrever o nosso (#24), expondo só em `127.0.0.1`.

## Instância e conexão

Todas as chamadas usam o cabeçalho `apikey`. **[docs]** [6]

- `POST /instance/create` com `instanceName`, `integration: "WHATSAPP-BAILEYS"`.
- `GET /instance/connect/{instancia}` devolve o QR code para parear o celular.
- `GET /instance/connectionState/{instancia}`: `open`, `connecting` ou `close`.

## Webhook de entrada

Configurado por instância em `POST /webhook/set/{instancia}`, com o objeto `webhook`: `enabled`, `url`,
`events`, `headers`, `byEvents`, `base64`. **[código]** Assinar só `MESSAGES_UPSERT` e
`CONNECTION_UPDATE`.

Corpo enviado **[código]**:

```json
{
  "event": "messages.upsert",
  "instance": "produdoc",
  "data": {
    "key": { "remoteJid": "556599990077@s.whatsapp.net", "fromMe": false, "id": "..." },
    "pushName": "Nome do perfil",
    "messageType": "conversation",
    "message": { "conversation": "oi" },
    "messageTimestamp": 1764350000
  },
  "apikey": "..."
}
```

- Texto chega em `message.conversation`; áudio, em `message.audioMessage`.
- Localização chega em `message.locationMessage` (`degreesLatitude`, `degreesLongitude`) **[código]**:
  vira o município da ficha (sede municipal mais próxima, aproximado) e a coordenada fica só na ficha
  (#27, ADR 0018). **Ainda não testada com um aparelho.**
- Convite por QR (#27): o QR da instituição abre `https://wa.me/<número do bot>?text=<mensagemDeConvite>`
  (`GET /instituicoes/minha`). O texto traz o código `PD-XXXXXX`, que leva o lead direto à instituição.
- Com `base64: true`, a mídia vem em `message.base64`.
- **Ignorar** `fromMe: true` e grupos (`@g.us`).
- O remetente pode vir como `@lid` (identificador que não é o telefone). A v2.3.8 troca por
  `remoteJidAlt` quando ele existe; há problemas abertos sobre isso. **[código]** [7]
- O corpo pode levar a chave da instância em `apikey`: **nunca registrar o corpo inteiro no log**.

**Na nossa API (#8):** configurar o webhook com `base64: false`, só o evento `MESSAGES_UPSERT` e
`headers: { "x-webhook-secret": "<EVOLUTION_WEBHOOK_SECRET>" }`.

**Autenticação.** Não há assinatura do corpo como na API oficial. Dá para configurar cabeçalhos
próprios em `headers`; com a chave `jwt_key`, a Evolution gera um `Authorization: Bearer <JWT>`.
**[código]** Nossa API deve recusar requisição sem o segredo.

**Reenvio.** Até 10 tentativas com espera crescente; respostas 400, 401, 403, 404 e 422 não são
reenviadas. **[código]** Gravar a mensagem na caixa de entrada, responder 200 e processar depois,
deduplicando por `instância:key.id` (ADR 0013). Se não conseguir gravar, responder 500 para a Evolution
reenviar. Não contar com o reenvio após reiniciar a Evolution: as tentativas ficam em memória.

### Caixas de entrada e de saída (#47)

Mensagem recebida e resposta ao agricultor passam por duas caixas duráveis (PostgreSQL com
`DATABASE_URL`; em memória sem ela). Um worker tenta de novo o que falhou, com espera crescente, e
recupera o que um reinício deixou preso. Variáveis (inteiros maiores ou iguais a 1; inválido vira o
padrão, com aviso no log):

| Variável                     | Padrão | O que faz                                                   |
| ---------------------------- | ------ | ----------------------------------------------------------- |
| `ENTRADA_MAX_TENTATIVAS`     | 5      | tentativas por mensagem e por resposta, a 1ª inclusive      |
| `ENTRADA_INTERVALO_SEGUNDOS` | 30     | espera depois da 1ª falha; dobra a cada falha (teto 30 min) |
| `ENTRADA_TRAVA_SEGUNDOS`     | 300    | tempo em processamento até ser tida como interrompida       |
| `ENTRADA_VARREDURA_SEGUNDOS` | 30     | de quanto em quanto tempo o worker olha as caixas           |
| `ENTRADA_SIMULTANEAS`        | 2      | famílias atendidas ao mesmo tempo                           |

Mensagens do mesmo telefone são atendidas em ordem, uma por vez; telefones diferentes, em paralelo
(ADR 0016). A transcrição continua uma por vez.

**Operação.** Mensagens e respostas que esgotaram as tentativas ficam guardadas. Para ver e reabrir
(com acesso autorizado ao banco; o conteúdo é dado pessoal):

```sql
select chave, tentativas, erro, atualizada_em from entradas_do_whatsapp where estado = 'esgotada';
update entradas_do_whatsapp set estado = 'recebida', tentativas = 0, proxima_tentativa_em = null
 where chave = '<chave>' and estado = 'esgotada';
-- o mesmo vale para respostas_do_whatsapp (reabrir: estado = 'pendente')
```

A entrega da resposta é **pelo menos uma vez**: se a Evolution aceitou mas a confirmação se perdeu, a
resposta pode chegar duas vezes.

## Mídia

Duas opções **[código]**:

1. `base64: true` no webhook (mais simples, corpo maior);
2. `POST /chat/getBase64FromMediaMessage/{instancia}` com `{ "message": { "key": { "id": "..." } } }`.

Proposta: a opção 2, atrás da porta `ArmazemDeMidia`, para só baixar mídia de quem já consentiu.

## Envio

**[código]** A documentação publicada descreve outro formato para o texto: confiar no código da versão
fixada e confirmar com a instância.

- Texto: `POST /message/sendText/{instancia}` com `{ "number": "...", "text": "..." }`.
- Voz: `POST /message/sendWhatsAppAudio/{instancia}` com `{ "number": "...", "audio": "..." }`; a Evolution
  converte para OGG/Opus e envia como mensagem de voz.

Não se aplicam a janela de 24 h, os modelos aprovados nem o preço por mensagem da API oficial.

## Nono dígito

Em DDDs a partir de 31 (inclui 65 e 66, de MT), o identificador pode vir sem o 9. **[terceiros]** [8] O
`Telefone` do PR #2 exige o 9 e ignora essas mensagens (reproduzido em teste local). Aceitar as duas
formas e responder para o identificador recebido.

## Configuração segura (padrões que precisam mudar)

| Variável da Evolution                      | Padrão do exemplo             | Usar                 |
| ------------------------------------------ | ----------------------------- | -------------------- |
| `AUTHENTICATION_API_KEY`                   | chave de exemplo pública      | chave própria        |
| `AUTHENTICATION_EXPOSE_IN_FETCH_INSTANCES` | `true`                        | `false`              |
| `TELEMETRY_ENABLED`                        | `true`                        | `false`              |
| `LOG_LEVEL`                                | inclui `WEBHOOKS` e `VERBOSE` | `ERROR,WARN`         |
| `DATABASE_SAVE_DATA_NEW_MESSAGE`           | `true`                        | avaliar (ver abaixo) |
| `DATABASE_SAVE_DATA_HISTORIC`              | `true`                        | `false`              |
| `DATABASE_SAVE_DATA_CONTACTS` e `_CHATS`   | `true`                        | `false`              |

A v2.3.8 também faz `console.log` de cada mensagem recebida, independentemente do `LOG_LEVEL`
**[código]**: o log do contêiner contém dado pessoal e precisa de retenção curta.

Não salvar mensagens pode impedir o download de mídia pela opção 2, que busca a mensagem pelo ID. Testar.

## Variáveis de ambiente da nossa API

| Variável                      | Para quê                          |
| ----------------------------- | --------------------------------- |
| `WHATSAPP_MODO`               | `console` (padrão) ou `evolution` |
| `EVOLUTION_URL`               | ex.: `http://127.0.0.1:8080`      |
| `EVOLUTION_API_KEY`           | chamar a Evolution                |
| `EVOLUTION_INSTANCIA`         | nome da instância                 |
| `WHATSAPP_NUMEROS_PERMITIDOS` | quem é atendido (#66)             |
| `EVOLUTION_WEBHOOK_SECRET`    | validar quem chama nosso webhook  |

Listadas no `.env.exemplo`.

## Ainda a confirmar

- Confirmação de entrega pelo evento `MESSAGES_UPDATE`.
- Download de mídia com o salvamento de mensagens desligado.
- Remetente que chega só como `@lid`.
- Forma exata do `locationMessage` num aparelho real (o campo segue o Baileys; ver #27).

## Fontes

1. [Repositório e README](https://github.com/evolution-foundation/evolution-api)
2. [Notas da 2.4.0-rc1](https://github.com/evolution-foundation/evolution-api/releases/tag/2.4.0-rc1)
3. [LICENSE](https://raw.githubusercontent.com/evolution-foundation/evolution-api/main/LICENSE)
4. [Evolution API e o risco de banimento](https://blog.cubosuite.com.br/evolution-api-do-whatsapp-o-que-e-riscos-e-alternativa-oficial-2026/) (empresa que vende alternativa)
5. [APIs não oficiais e bloqueio](https://siriuscrm.com.br/blog/whatsapp-api-oficial-meta-crm) (idem)
6. [Instalação](https://docs.evolutionfoundation.com.br/evolution-api/installation.md)
7. [Problemas abertos sobre LID](https://github.com/evolution-foundation/evolution-api/issues?q=is%3Aissue+is%3Aopen+lid)
8. [Relato do nono dígito](https://github.com/automagik-dev/omni/issues/1279)
