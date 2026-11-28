"""Mede a taxa de acerto por palavra numa pasta com pares NOME.ogg + NOME.txt (texto lido).

Uso: python medir.py pasta/
Somente audios FICTICIOS.
"""
import re
import sys
from pathlib import Path

from transcrever import carregar, transcrever


def palavras(texto):
    return re.findall(r"\w+", texto.lower())


def erros(esperado, obtido):
    """Distancia de edicao entre as listas de palavras."""
    linha = list(range(len(obtido) + 1))
    for i, e in enumerate(esperado, 1):
        anterior, linha[0] = linha[0], i
        for j, o in enumerate(obtido, 1):
            anterior, linha[j] = linha[j], min(linha[j] + 1, linha[j - 1] + 1, anterior + (e != o))
    return linha[-1]


modelo = carregar()
total_erros = total_palavras = 0
for referencia in sorted(Path(sys.argv[1]).glob("*.txt")):
    audio = referencia.with_suffix(".ogg")
    if not audio.exists():
        continue
    esperado = palavras(referencia.read_text(encoding="utf-8"))
    saida = transcrever(modelo, str(audio))
    n = erros(esperado, palavras(saida["texto"]))
    total_erros += n
    total_palavras += len(esperado)
    print(f"{audio.name}: {n} erros em {len(esperado)} palavras, confianca {saida['confianca']}")
    print(f"  {saida['texto']}")

if not total_palavras:
    sys.exit("nenhum par .ogg + .txt encontrado")
print(f"acerto por palavra: {max(0, 1 - total_erros / total_palavras):.1%}")
