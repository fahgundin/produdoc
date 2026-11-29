"""Converte o Tucano2-qwen: arquitetura Qwen3, mas tokenizador proprio (BPE com Metaspace e bytes
<0x..>), que o llama.cpp trata como 'llama'. A pontuacao de cada token e a ordem da juncao (merge)
que o cria; sem isso o llama.cpp parte o texto diferente do original. Nao altera o llama.cpp."""
import json, runpy, sys
from pathlib import Path
RAIZ = Path(__file__).parent / "llama.cpp"
sys.path[:0] = [str(RAIZ / "gguf-py"), str(RAIZ)]
import gguf
from conversion.qwen import Qwen3Model

def set_vocab(self):
    bpe = json.loads((self.dir_model / "tokenizer.json").read_text(encoding="utf-8"))["model"]
    ordem = {}
    for posicao, par in enumerate(bpe["merges"]):
        junto = "".join(par.split(" ") if isinstance(par, str) else par)
        ordem.setdefault(bpe["vocab"].get(junto), posicao)
    tokens, notas, tipos = [], [], []
    for i, (texto, _, tipo) in enumerate(gguf.LlamaHfVocab(self.dir_model).all_tokens()):
        tokens.append(texto)
        notas.append(-float(ordem.get(i, len(bpe["merges"]) + i)))
        tipos.append(tipo)
    w = self.gguf_writer
    w.add_tokenizer_model("llama")
    w.add_tokenizer_pre("default")
    w.add_token_list(tokens)
    w.add_token_scores(notas)
    w.add_token_types(tipos)
    gguf.SpecialVocab(self.dir_model, n_vocab=len(tokens)).add_to_gguf(w)
    w.add_add_space_prefix(False)

Qwen3Model.set_vocab = set_vocab
sys.argv[0] = str(RAIZ / "convert_hf_to_gguf.py")
runpy.run_path(sys.argv[0], run_name="__main__")
