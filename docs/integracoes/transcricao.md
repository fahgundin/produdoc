# Transcrição de áudio

Adaptador `TranscritorFasterWhisper` da porta `Transcritor` (ADR 0010).

## Preparar

```bash
python -m venv .venv && .venv/bin/pip install faster-whisper
# baixa o modelo uma vez; depois disso a transcrição não usa rede
.venv/bin/python -c "from faster_whisper import WhisperModel; WhisperModel('medium', download_root='/caminho/para/modelos')"
```

No `.env`, com caminhos absolutos: `TRANSCRICAO_PYTHON`, `AUDIO_PASTA` e `TRANSCRICAO_MODELOS`
(ver `.env.exemplo`). Sem `TRANSCRICAO_PYTHON` e `AUDIO_PASTA`, o agricultor é convidado a escrever.

A referência do áudio é o nome do arquivo dentro de `AUDIO_PASTA`. Enquanto o download da Meta (#8) não
existe, ponha o arquivo na pasta e use o nome dele como `audio.id` no webhook.

## Retenção

O áudio em `AUDIO_PASTA` é apagado depois de `AUDIO_RETENCAO_DIAS` (padrão e máximo: 15, o prazo que o
texto do consentimento promete), na subida da API e a cada hora. A idade vem da data de modificação do arquivo. A transcrição fica em memória junto da confiança
média, e se perde quando a API reinicia. O texto também fica na linha do tempo da ficha. A Evolution
pode guardar a própria cópia da mensagem, que este prazo não apaga (ver [consentimento.md](consentimento.md)).

## Taxa de acerto

```bash
.venv/bin/python apps/api/transcricao/medir.py pasta-com-pares-ogg-e-txt/
```

**A bateria com áudios gravados pelo time ainda não foi feita.** O único número até agora é de **um** áudio
de **voz sintética** (45 palavras), que não representa fala real, sotaque nem ruído:

| Modelo   | Acerto por palavra | Tempo (CPU, com carga) | Erros em termos do domínio      |
| -------- | ------------------ | ---------------------- | ------------------------------- |
| `small`  | 86,7%              | cerca de 5 s           | "pronafo", "car", "Mato-Brosso" |
| `medium` | 88,9%              | cerca de 9 s           | "Mato Brosso"                   |

Parte dos erros contados é de grafia ("68" no lugar de "sessenta e oito").

Para a bateria: áudios **fictícios**, de pessoas diferentes, com os termos CAF, CAR, Pronaf, módulo fiscal
e hectare. Os áudios não entram no repositório.

### Vocabulário do campo (2026-11-29, #146)

A transcrição recebe uma lista curta de termos esperados (`hotwords`, em `transcrever.py`). Medido com 8
frases fictícias gravadas pelo WhatsApp (68 palavras), modelo `medium`, CPU de 6 núcleos. Números e
"está/tá" contaram como acerto.

| `medium`        | Erros | Acerto por palavra | Tempo por áudio |
| --------------- | ----- | ------------------ | --------------- |
| Sem vocabulário | 4     | 94,1%              | 3,3 s           |
| Com vocabulário | 2     | 97,1%              | 3,6 s           |

Com a lista, "CAF", "Pronaf" e "Empaer" passaram a sair certos, e a frase com "carro" e "café" não virou
CAR nem CAF. Surgiu um erro ("milho" lido como "milha"). Amostra pequena: não é taxa de acerto. O
`large-v3-turbo` não foi comparado.

## Pendências

- O webhook só responde depois de transcrever. Antes de ligar um provedor real, que reenvia quando a
  resposta demora, a transcrição precisa sair do ciclo da requisição.
- Vários áudios ao mesmo tempo abrem vários processos, sem limite.
- Só há transcrição depois do aceite (`consentimento.md`).

## Download

Com `WHATSAPP_MODO=evolution` e `AUDIO_PASTA`, o áudio é baixado como `<id da mensagem>.ogg` (exige o
salvamento de mensagens ligado na Evolution). Número novo não tem o primeiro áudio baixado. Fora desse
modo, ponha o arquivo na pasta à mão.
