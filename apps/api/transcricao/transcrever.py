"""Transcreve um audio em portugues, na CPU, e imprime JSON: {"texto": ..., "confianca": 0..1}.

Uso: python transcrever.py audio.ogg
So usa modelo ja baixado: nada do audio sai da maquina.
Ambiente: TRANSCRICAO_MODELO (padrao: medium), TRANSCRICAO_MODELOS (pasta dos modelos).
"""
import json
import math
import os
import sys

from faster_whisper import WhisperModel


# Dica de palavras esperadas. Mantenha curta e meça antes e depois (docs/integracoes/transcricao.md).
VOCABULARIO = (
    "CAF, CAR, Pronaf, hectare, alqueire, módulo fiscal, assentamento, arrendamento, posse, "
    "Empaer, Incra"
)


def carregar():
    return WhisperModel(
        os.environ.get("TRANSCRICAO_MODELO") or "medium",
        device="cpu",
        compute_type="int8",
        download_root=os.environ.get("TRANSCRICAO_MODELOS") or None,
        local_files_only=True,
    )


def transcrever(modelo, caminho):
    trechos, _ = modelo.transcribe(caminho, language="pt", beam_size=5, hotwords=VOCABULARIO)
    trechos = list(trechos)
    duracao = sum(t.end - t.start for t in trechos)
    confianca = (
        sum(math.exp(t.avg_logprob) * (t.end - t.start) for t in trechos) / duracao
        if duracao
        else 0.0
    )
    return {"texto": " ".join(t.text.strip() for t in trechos), "confianca": round(confianca, 3)}


if __name__ == "__main__":
    print(json.dumps(transcrever(carregar(), sys.argv[1])))
