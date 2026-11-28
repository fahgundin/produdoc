import type {
  CenarioDto,
  ConversaDto,
  EstadoDoDebugDto,
  ExecucaoDto,
  FamiliaDoDebugDto,
  ResultadoDoDebugDto,
} from '@produdoc/contratos';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { ClienteDebug } from './cliente-debug';

const CENARIOS: { id: CenarioDto; rotulo: string }[] = [
  { id: 'primeiro-contato', rotulo: 'Primeiro contato (produtor novo)' },
  { id: 'produtor-conhecido', rotulo: 'Produtor conhecido pergunta o que falta' },
  { id: 'pedido-de-ajuda', rotulo: 'Pedido de ajuda' },
  { id: 'mudanca-do-proximo-documento', rotulo: 'Intermediário confere o próximo documento' },
];

const NOVO = '__novo__';

export function App({ api }: { api: ClienteDebug }) {
  const [estado, setEstado] = useState<EstadoDoDebugDto | null>(null);
  const [familias, setFamilias] = useState<FamiliaDoDebugDto[]>([]);
  const [execucoes, setExecucoes] = useState<ExecucaoDto[]>([]);
  const [conversa, setConversa] = useState<ConversaDto | null>(null);
  const [selecionado, setSelecionado] = useState('');
  const [novoTelefone, setNovoTelefone] = useState('5565999990950');
  const [novoNome, setNovoNome] = useState('Produtor Simulado');
  const [texto, setTexto] = useState('');
  const [audio, setAudio] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  /** Telefone escolhido agora: respostas atrasadas de outra conversa são descartadas. */
  const escolhidoAgora = useRef('');

  const tratar = (e: unknown) => setErro(e instanceof Error ? e.message : String(e));

  const atualizarListas = useCallback(async () => {
    const [f, e] = await Promise.all([api.familias(), api.execucoes()]);
    setFamilias(f);
    setExecucoes(e);
  }, [api]);

  useEffect(() => {
    Promise.all([api.estado().then(setEstado), atualizarListas()]).catch(tratar);
  }, [api, atualizarListas]);

  const aplicar = async (r: ResultadoDoDebugDto) => {
    escolhidoAgora.current = r.conversa.telefone;
    setConversa(r.conversa);
    setSelecionado(r.conversa.telefone);
    await atualizarListas();
  };

  const executar = async (acao: () => Promise<void>) => {
    setErro(null);
    setOcupado(true);
    try {
      await acao();
    } catch (e) {
      tratar(e);
    } finally {
      setOcupado(false);
    }
  };

  const telefoneAtual = selecionado === NOVO ? novoTelefone : selecionado;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!telefoneAtual || !texto.trim()) return;
    void executar(async () => {
      await aplicar(
        await api.enviar({
          telefone: telefoneAtual,
          texto,
          tipo: audio ? 'audio' : 'texto',
          ...(selecionado === NOVO && novoNome ? { nomePerfil: novoNome } : {}),
        }),
      );
      setTexto('');
    });
  };

  const escolher = (valor: string) => {
    escolhidoAgora.current = valor;
    setSelecionado(valor);
    setConversa(null);
    if (valor && valor !== NOVO) {
      api
        .conversa(valor)
        .then((c) => {
          if (escolhidoAgora.current === valor) setConversa(c);
        })
        .catch(tratar);
    }
  };

  const ficha = conversa?.ficha;

  return (
    <div className="debug">
      <header>
        <h1>Produdoc · debug</h1>
        <p className="aviso">
          Só desenvolvimento · dados fictícios · nenhuma mensagem é enviada de verdade
        </p>
      </header>
      {erro && (
        <p role="alert" className="erro">
          {erro}
        </p>
      )}

      <section aria-labelledby="t-adaptadores" className="adaptadores">
        <h2 id="t-adaptadores">Adaptadores</h2>
        <ul>
          {estado?.adaptadores.map((a) => (
            <li key={a.porta}>
              <span className={`estado estado-${a.estado}`}>{a.estado}</span>{' '}
              <strong>{a.porta}</strong>
              <br />
              <small>{a.adaptador}</small>
              {a.observacao && (
                <>
                  <br />
                  <small>{a.observacao}</small>
                </>
              )}
              <br />
              <small>
                {a.ultimaVerificacao
                  ? `Verificado ${new Date(a.ultimaVerificacao.em).toLocaleTimeString('pt-BR')}: ${a.ultimaVerificacao.ok ? 'ok' : 'falhou'} — ${a.ultimaVerificacao.detalhe}`
                  : 'Nunca verificado'}
              </small>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="primario"
          disabled={ocupado}
          onClick={() => void executar(async () => setEstado(await api.verificarAdaptadores()))}
        >
          Verificar conexões agora
        </button>

        <h2>Simular falhas</h2>
        <label>
          <input
            type="checkbox"
            checked={estado?.simulacoes.falhaNoEnvio ?? false}
            onChange={(e) =>
              void executar(async () =>
                setEstado(await api.simular({ falhaNoEnvio: e.target.checked })),
              )
            }
          />{' '}
          Falha no envio de mensagem
        </label>
        <label>
          <input
            type="checkbox"
            checked={estado?.simulacoes.transcricaoIndisponivel ?? false}
            onChange={(e) =>
              void executar(async () =>
                setEstado(await api.simular({ transcricaoIndisponivel: e.target.checked })),
              )
            }
          />{' '}
          Transcrição indisponível
        </label>

        <h2>Cenários</h2>
        {CENARIOS.map((c) => (
          <button
            key={c.id}
            type="button"
            disabled={ocupado}
            onClick={() => void executar(async () => aplicar(await api.cenario(c.id)))}
          >
            {c.rotulo}
          </button>
        ))}
      </section>

      <section aria-labelledby="t-conversa" className="conversa">
        <h2 id="t-conversa">Conversa</h2>
        <label>
          Produtor
          <select value={selecionado} onChange={(e) => escolher(e.target.value)}>
            <option value="">Escolha uma família fictícia…</option>
            {familias.map((f) => (
              <option key={f.fichaId} value={f.telefone}>
                {f.nomeResponsavel} ({f.municipio || 'sem município'} · {f.etapa})
              </option>
            ))}
            <option value={NOVO}>Novo produtor simulado…</option>
          </select>
        </label>
        {selecionado === NOVO && (
          <div className="novo">
            <label>
              Telefone fictício
              <input value={novoTelefone} onChange={(e) => setNovoTelefone(e.target.value)} />
            </label>
            <label>
              Nome no WhatsApp
              <input value={novoNome} onChange={(e) => setNovoNome(e.target.value)} />
            </label>
          </div>
        )}
        <ol className="mensagens" aria-label="Mensagens">
          {conversa?.mensagens.map((m, i) => (
            <li
              key={i}
              className={m.direcao}
              title={m.correlacao ? `correlação ${m.correlacao}` : undefined}
            >
              <span>{m.texto}</span>
              <time>{new Date(m.em).toLocaleTimeString('pt-BR')}</time>
            </li>
          ))}
          {conversa && conversa.mensagens.length === 0 && (
            <li className="vazio">Sem mensagens nesta sessão da API.</li>
          )}
        </ol>
        <form onSubmit={enviar}>
          <input
            aria-label="Mensagem do produtor"
            placeholder={audio ? 'O que o produtor diria no áudio…' : 'Mensagem do produtor…'}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            disabled={!telefoneAtual}
          />
          <label>
            <input type="checkbox" checked={audio} onChange={(e) => setAudio(e.target.checked)} />{' '}
            como áudio
          </label>
          <button type="submit" disabled={ocupado || !telefoneAtual || !texto.trim()}>
            Enviar
          </button>
        </form>
      </section>

      <section aria-labelledby="t-ficha" className="ficha">
        <h2 id="t-ficha">Ficha vinculada</h2>
        {ficha ? (
          <>
            <p>
              <strong>{ficha.nomeResponsavel}</strong> · {ficha.municipio || 'sem município'}/
              {ficha.uf}
            </p>
            <p>
              Etapa: <strong>{ficha.etapa}</strong> · Origem: {ficha.origem} · {ficha.progresso}%
              conferido
            </p>
            <p>
              Próximo passo:{' '}
              <strong>
                {ficha.proximoPasso
                  ? `${ficha.proximoPasso.nome} (${ficha.proximoPasso.situacao})`
                  : 'nenhum'}
              </strong>
            </p>
            <p>Instituição: {ficha.instituicaoId ?? 'fila geral (sem instituição)'}</p>
            {estado && (
              <a
                href={`${estado.painelUrl}/?ficha=${encodeURIComponent(ficha.id)}`}
                target="_blank"
                rel="noreferrer"
              >
                Abrir no painel do intermediário ↗
              </a>
            )}
          </>
        ) : (
          <p>Nenhuma ficha vinculada a esta conversa ainda.</p>
        )}

        <h2>Execuções</h2>
        <ol className="execucoes" aria-label="Execuções">
          {execucoes.map((e) => (
            <li key={e.correlacao} className={e.ok ? 'ok' : 'falha'}>
              <details>
                <summary>
                  {e.ok ? '✔' : '✖'} {e.descricao} · {e.duracaoMs} ms{e.acao ? ` · ${e.acao}` : ''}
                </summary>
                <p>
                  <code>{e.correlacao}</code>
                </p>
                {e.erro && <p className="erro">{e.erro}</p>}
                <ul>
                  {e.etapas.map((t, i) => (
                    <li key={i}>
                      {t.ok ? '✔' : '✖'} {t.nome} · {t.duracaoMs} ms{t.erro ? ` — ${t.erro}` : ''}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
