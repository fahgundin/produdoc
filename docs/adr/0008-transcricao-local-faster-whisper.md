# 0008 — Transcrição de áudio na própria máquina com faster-whisper

**Status:** proposta

## Contexto

O agricultor manda áudio (OGG/Opus), que contém dado pessoal. A issue #10 pede que a escolha do serviço
considere custo, privacidade e onde o dado é processado. A base legal e o consentimento (LGPD) ainda são
pergunta em aberto em `PROJETO.md`.

## Decisão

Transcrever na máquina que roda a API, com [faster-whisper](https://github.com/SYSTRAN/faster-whisper)
(modelo `medium`, CPU, int8; é mais lento que o `small`, mas errou menos nos termos do domínio), chamado como processo Python atrás da porta `Transcritor`.

Não foi comparado com serviços pagos de transcrição: a alternativa envia o áudio a um terceiro, o que
exigiria resolver antes a base legal.

## Consequências

- Sem custo por minuto e o áudio não sai da máquina.
- O servidor precisa de Python, do pacote `faster-whisper` e do modelo baixado.
- O modelo é carregado a cada áudio. Com volume, passa a valer um processo que fique no ar.
- A qualidade com sotaque regional ainda não foi medida (ver `docs/integracoes/transcricao.md`).
- Trocar de serviço é escrever outro adaptador da mesma porta.
