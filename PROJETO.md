# PROJETO.md — Escopo do produto e do MVP

> A linha central do projeto está no repositório de pesquisa
> ([`desafio3-hackathon-impacthub/PROJETO.md`](https://github.com/fahgundin/desafio3-hackathon-impacthub/blob/main/PROJETO.md)).
> Este arquivo diz **o que o código implementa**. Toda issue precisa caber aqui; mudar este escopo exige
> PR com linha em `DECISOES.md`.

## Em uma frase

Uma **ficha única da família agricultora**, alimentada por duas frentes: o **agricultor, pelo WhatsApp**
(texto e áudio, um passo por vez) e o **intermediário, por um painel** (técnico de ATER, consultor de
banco, cooperativa, órgão público ou ONG), para levar a família à **prontidão documental para o crédito**.

## Quem usa

| Ator                                                                                                | Canal               | O que precisa                                                                                              |
| --------------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------- |
| Agricultor familiar (provavelmente mais velho, pouca escolaridade, pouca intimidade com tecnologia) | WhatsApp, com áudio | Saber o **próximo passo**, mandar foto de documento, receber aviso, pedir ajuda a uma pessoa               |
| Intermediário (Empaer/ATER, sindicato, cooperativa, banco, ONG, órgão público)                      | Painel web          | Fila de famílias priorizada, ficha completa, marcar a situação de cada documento, criar ficha sem WhatsApp |

## Princípios de desenho (vêm da pesquisa)

1. **O agricultor não preenche formulário longo.** O que é complexo fica com o intermediário treinado.
2. **Um passo por vez** para o agricultor; a lista completa fica no painel.
3. **Uma ficha por família**, criada pelo WhatsApp ou direto pelo painel.
4. **O bot resolve o simples e passa o resto adiante:** dúvida, medo e caso complexo vão para uma pessoa.
5. **Áudio e transcrição são rascunho**; nada vai para documento sem confirmação humana.
6. **Orientação é conteúdo curado** com fonte, nunca resposta livre de IA.
7. **Privacidade por padrão:** CPF mascarado, cada intermediário vê só o que lhe cabe (pós-MVP: por área).

## MVP (o que está e vai estar no código)

Recorte: **Mato Grosso**, documentos das **camadas 1 a 4** (análise
`solucao-acompanhamento-whatsapp-painel.md` da pesquisa).

| Camada                | Documentos no MVP                      |
| --------------------- | -------------------------------------- |
| 1. Pessoais           | CPF, RG/CNH, comprovante de residência |
| 2. Enquadramento      | CAF                                    |
| 3. Terra              | um comprovante de posse/propriedade    |
| 4. Ambiental (núcleo) | CAR, consulta de embargo (Ibama)       |

Situações de cada documento: `pendente` → `enviado` → `conferido`, ou `irregular` (com observação).

### Frente 1 — WhatsApp do agricultor

- [x] Webhook da Evolution API (texto e áudio), com segredo e sem atender a mesma mensagem duas vezes
- [x] Número novo cria ficha rascunho e recebe boas-vindas + próximo passo
- [x] Número conhecido recebe o próximo passo; "ajuda", "não entendi", "medo" → encaminha para pessoa
- [x] Aviso automático quando o intermediário muda o próximo passo
- [x] Envio pela Evolution API (`WHATSAPP_MODO=evolution`), ver
      [docs/integracoes/whatsapp.md](docs/integracoes/whatsapp.md)
- [ ] Baixar a mídia recebida (áudio e foto) (#42)
- [ ] Receber foto de documento e marcar como `enviado`
- [x] Dados cadastrais extraídos do que o agricultor conta (rascunho; confiança baixa marcada para revisão; texto hoje, áudio quando houver transcrição)
- [ ] Transcrição de áudio (adaptador da porta `Transcritor`)
- [x] Fila de atendimento humano para mensagens encaminhadas (destaque até uma pessoa responder, #21)

### Frente 2 — Painel do intermediário

- [x] Fila de fichas (irregular primeiro, depois menor progresso), filtro por UF/município
- [x] Ficha completa com documentos por camada; mudar situação (irregular pede observação)
- [x] Criar ficha sem WhatsApp (API)
- [x] Formulário de criação de ficha no painel, com convite opcional ao WhatsApp (só com consentimento confirmado)
- [x] Linha do tempo da ficha (mensagens, etapa, documento e campo) e resposta ao agricultor pelo painel
- [x] Autenticação do intermediário e visibilidade por instituição (logins de demonstração no README)
- [x] Persistência real (PostgreSQL), com memória como alternativa de desenvolvimento

### Checagens automáticas

- [x] Consulta de embargo nos dados abertos do Ibama (porta + adaptador), acionada pelo intermediário; automática só após o consentimento (#9), ver [docs/integracoes/embargos-ibama.md](docs/integracoes/embargos-ibama.md)

### Ferramenta de desenvolvimento

- [x] Painel de debug (#32): simula conversas pelo mesmo processamento do webhook, mostra a ficha
      vinculada, o diagnóstico dos adaptadores e as execuções. **Só para desenvolvedores, nunca em produção**
      (ver `docs/debug.md`). Não é funcionalidade do produto.

## Fora do escopo do MVP

Não implementar sem decisão em `DECISOES.md`: outras UFs; camadas 5 a 7 (fiscal, sanitário, projeto de
crédito); mapa/perímetro do imóvel; emissão de documentos em nome do agricultor; integração com
sistemas de bancos ou órgãos; assistente de IA com resposta livre; app nativo.

## Perguntas em aberto (afetam o código)

Vindas da análise crítica da pesquisa (`analise-ideia-central-projeto.md`):

- Quais cadastros oficiais têm API ou dado aberto (Sicar, SIGEF, CAF, Ibama)? Define as checagens.
- Risco de bloqueio do número com a Evolution API (não oficial): aceitável só na demonstração; o canal
  de um piloto continua em aberto.
- LGPD: base legal, consentimento por intermediário, guarda de áudio. Condição para piloto com dado real.
- Vínculo telefone ↔ CPF com confirmação humana (celular compartilhado na família).

## Métricas que o produto deve permitir medir

Famílias com CAF válido; CAR sem pendência; embargos com saída encaminhada; tempo entre o primeiro
contato e a ficha completa; mensagens encaminhadas para pessoa.
