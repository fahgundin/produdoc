# Roteiro de demonstração do MVP

Para apresentar o caminho completo: a família chega pelo WhatsApp, conta a história, confirma o que o
produto entendeu, e o intermediário assume, confere e exporta a ficha. Dura cerca de 10 minutos.

**Só dados fictícios.** Não digite nome, CPF ou telefone de gente de verdade.

## Subir

Precisa de Docker com Compose. Nada de Node nem de `.env`.

```bash
docker compose up --build
```

| O quê  | Endereço                |
| ------ | ----------------------- |
| Painel | <http://localhost:5173> |
| API    | <http://localhost:3333> |

Sobem o PostgreSQL, a API e o painel, com três famílias fictícias de MT e os
[logins de demonstração](../README.md#logins-de-demonstração) (senha `demo-produdoc`).

- Portas ocupadas (por um `pnpm dev`, por exemplo):
  `env DEMO_PORTA_API=13333 DEMO_PORTA_PAINEL=15173 docker compose up --build`, e use o mesmo
  `DEMO_PORTA_API` no script de mensagens.
- Parar: `docker compose down`. Voltar ao estado inicial (apaga o banco da demonstração):
  `docker compose down -v`.

## O que a demonstração não faz

O ambiente é fechado de propósito: não lê o `.env`, **não envia WhatsApp** e não chama serviço externo.

- **WhatsApp:** as mensagens do agricultor são simuladas por `scripts/demo-mensagem.sh`, pelo mesmo
  webhook que a Evolution usa. As respostas do bot são lidas na linha do tempo da ficha.
- **Áudio:** a transcrição e o download de mídia não estão nas imagens, então a história vai por
  **texto**. Para mostrar o passo do áudio, veja [Com áudio](#com-áudio).
- Também ficam desligados a checagem de embargo, a leitura de fotos de documento e o classificador de
  intenção.

## Roteiro

Rode as mensagens uma de cada vez, em outro terminal, esperando um ou dois segundos entre elas.

### 1. O lead chega pelo WhatsApp

```bash
./scripts/demo-mensagem.sh "Oi"
./scripts/demo-mensagem.sh "SIM"
./scripts/demo-mensagem.sh "José Exemplo de Souza"
```

O bot pede o consentimento, depois o nome completo, depois o CPF. No painel, entre como
`tecnica@cooperativa-exemplo.org`.

**Para mostrar:** uma pergunta por vez, sem formulário.

### 2. A família conta a história (áudio, aqui em texto)

```bash
./scripts/demo-mensagem.sh "Tenho um sítio próprio de 20 hectares, crio gado de leite e planto mandioca."
```

### 3. Devolutiva

O bot responde o que entendeu (tamanho da terra, posse e produção) e pede SIM ou NÃO. A ficha vira lead.

```bash
./scripts/demo-mensagem.sh "SIM"
./scripts/demo-mensagem.sh "111.444.777-35"
./scripts/demo-mensagem.sh "SIM"
```

O CPF acima é de teste. **Para mostrar:** nada vale sem a confirmação; os dados passam de rascunho para
confirmado pelo agricultor, e o CPF aparece mascarado.

### 4. O intermediário revisa

1. **Caixa de leads** → **Assumir** o lead "José Exemplo de Souza".
2. Abra a ficha. Em **Dados da família e da propriedade**, use **Confirmar** na área da terra.
3. Veja a **Linha do tempo** com a conversa inteira.

### 5. Checklist

Em **Checklist de documentos**, marque o CPF como conferido e mostre os itens por camada, com órgão
emissor e próximo passo. Para um caso com pendência ambiental, abra a ficha de "Ana Teste Pereira"
(CAR irregular).

### 6. Exportação

Na ficha do José, em **Exportar a ficha**, use **Baixar PDF** (ou **Baixar CSV**).

**Para mostrar:** só o dado conferido pelo intermediário sai com valor; o resto sai como pendente.

## Quem não tem CAR (#96)

Use outro número (veja as opções em `scripts/demo-mensagem.sh`) e envie, uma de cada vez:

`não tenho CAR` → `SIM` → `Maria Exemplo da Silva` → `Poconé` → `529.982.247-25` → `SIM` →
`Sítio Exemplo` → `SIM` → `nunca fiz` → `tenho a posse` → `tenho uma declaração` → `não tenho` →
`tenho` → `SIM`

**Para mostrar:** uma pergunta por vez; o bot não promete inscrição; no fim entrega contato, mensagem
para copiar e resumo. No painel, a ficha tem o quadro **Atendimento sem CAR** com o que foi relatado.

**Ainda falta validar à mão** (nada disto foi feito): o caminho por WhatsApp real com áudio e os
contatos publicados pela Sema-MT.

## Com áudio

Para o passo 2 em áudio há dois caminhos, ambos fora do Docker (`pnpm dev`, veja o
[README](../README.md)):

- **Áudio simulado:** o [painel de debug](debug.md) trata um texto como se fosse a transcrição de um
  áudio. Não precisa de WhatsApp.
- **Áudio de verdade:** exige a Evolution ([WhatsApp](integracoes/whatsapp.md)) e o faster-whisper
  ([transcrição](integracoes/transcricao.md)), com um número de teste na lista de permitidos.
