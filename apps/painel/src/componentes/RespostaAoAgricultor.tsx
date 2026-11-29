import { Send } from 'lucide-react';
import { useState } from 'react';

interface Props {
  /** Devolve `true` se a mensagem foi enviada (aí o campo é limpo). */
  aoEnviar: (texto: string) => Promise<boolean>;
}

/** O intermediário responde pelo painel; a mensagem sai pelo mesmo número do WhatsApp. */
export function RespostaAoAgricultor({ aoEnviar }: Props) {
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);

  return (
    <form
      className="resposta rounded-xl border border-pd-border bg-white p-5 shadow-pd"
      onSubmit={(e) => {
        e.preventDefault();
        setEnviando(true);
        void aoEnviar(texto)
          .then((enviada) => enviada && setTexto(''))
          .finally(() => setEnviando(false));
      }}
    >
      <label>
        Responder pelo WhatsApp
        <textarea
          value={texto}
          maxLength={4096}
          rows={3}
          onChange={(e) => setTexto(e.target.value)}
        />
      </label>
      <button
        type="submit"
        className="inline-flex items-center gap-2 justify-self-start"
        disabled={enviando || !texto.trim()}
      >
        <Send className="size-4" aria-hidden />
        Enviar
      </button>
    </form>
  );
}
