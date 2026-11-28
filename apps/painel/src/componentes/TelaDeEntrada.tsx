import { useState, type FormEvent } from 'react';

interface Props {
  aoEntrar: (email: string, senha: string) => Promise<void>;
  /** Mostra os logins de demonstração (só em desenvolvimento). */
  loginsDeDemonstracao?: readonly string[];
}

export function TelaDeEntrada({ aoEntrar, loginsDeDemonstracao = [] }: Props) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await aoEntrar(email, senha);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={(e) => void enviar(e)} className="entrada">
      <h2>Entrar</h2>
      <label>
        E-mail
        <input
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </label>
      <label>
        Senha
        <input
          type="password"
          autoComplete="current-password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          required
        />
      </label>
      {erro && <p role="alert">{erro}</p>}
      <button type="submit" disabled={enviando}>
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
      {loginsDeDemonstracao.length > 0 && (
        <aside>
          <p>Logins de demonstração (senha no README):</p>
          <ul>
            {loginsDeDemonstracao.map((l) => (
              <li key={l}>
                <button type="button" onClick={() => setEmail(l)}>
                  {l}
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </form>
  );
}
