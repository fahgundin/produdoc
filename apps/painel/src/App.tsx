import type { FichaDetalheDto, FichaResumoDto, UsuarioDto } from '@produdoc/contratos';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FichaDaFamilia } from './componentes/FichaDaFamilia';
import { FilaDeFichas } from './componentes/FilaDeFichas';
import { TelaDeEntrada } from './componentes/TelaDeEntrada';
import { sessaoExpirou, type ClienteApi } from './servicos/cliente-api';

interface Props {
  api: ClienteApi;
  loginsDeDemonstracao?: readonly string[];
  /** Ficha a abrir assim que houver sessão (link `?ficha=<id>`, usado pelo painel de debug). */
  fichaInicial?: string | null;
}

export function App({ api, loginsDeDemonstracao, fichaInicial }: Props) {
  const [usuario, setUsuario] = useState<UsuarioDto | null | undefined>(undefined);
  const [fichas, setFichas] = useState<FichaResumoDto[]>([]);
  const [aberta, setAbertaNoEstado] = useState<FichaDetalheDto | null>(null);
  // Id da ficha aberta agora: resposta que chega depois de o usuário voltar ou abrir outra ficha é descartada.
  const abertaId = useRef<string | null>(null);
  const setAberta = useCallback((ficha: FichaDetalheDto | null) => {
    abertaId.current = ficha?.id ?? null;
    setAbertaNoEstado(ficha);
  }, []);
  const [erro, setErro] = useState<string | null>(null);

  const tratar = useCallback(
    (e: unknown) => {
      if (sessaoExpirou(e)) {
        setUsuario(null);
        setAberta(null);
        setErro('Sua sessão terminou. Entre novamente.');
        return;
      }
      setErro(e instanceof Error ? e.message : String(e));
    },
    [setAberta],
  );

  const recarregar = useCallback(
    () => api.listarFichas().then(setFichas).catch(tratar),
    [api, tratar],
  );

  useEffect(() => {
    api.usuarioAtual().then(setUsuario).catch(tratar);
  }, [api, tratar]);

  useEffect(() => {
    if (usuario) void recarregar();
  }, [usuario, recarregar]);

  useEffect(() => {
    if (usuario && fichaInicial) api.buscarFicha(fichaInicial).then(setAberta).catch(tratar);
  }, [api, usuario, fichaInicial, tratar]);

  if (usuario === undefined) return <main aria-busy="true" />;

  if (usuario === null) {
    return (
      <main>
        <h1>Produdoc — fichas das famílias</h1>
        {erro && <p role="status">{erro}</p>}
        <TelaDeEntrada
          loginsDeDemonstracao={loginsDeDemonstracao ?? []}
          aoEntrar={async (email, senha) => {
            setUsuario(await api.entrar(email, senha));
            setErro(null);
          }}
        />
      </main>
    );
  }

  return (
    <main>
      <header>
        <h1>Fichas das famílias</h1>
        <p>
          {usuario.nome} · {usuario.instituicaoId}{' '}
          <button
            type="button"
            onClick={() => {
              api.sair();
              setUsuario(null);
              setAberta(null);
            }}
          >
            Sair
          </button>
        </p>
      </header>
      {erro && <p role="alert">{erro}</p>}
      {aberta ? (
        <FichaDaFamilia
          ficha={aberta}
          usuarioId={usuario.id}
          aoVoltar={() => {
            setAberta(null);
            void recarregar();
          }}
          aoResponder={(texto) =>
            api.responderAoAgricultor(aberta.id, texto).then(
              (ficha) => {
                // A mensagem saiu de qualquer jeito; só atualiza a tela se ainda for a mesma ficha.
                if (abertaId.current === ficha.id) setAberta(ficha);
                setErro(null);
                return true;
              },
              (e: unknown) => {
                tratar(e);
                return false;
              },
            )
          }
          aoAtualizar={(tipo, situacao, obs) =>
            api
              .atualizarDocumento(aberta.id, tipo, situacao, obs)
              .then((ficha) => {
                if (abertaId.current === ficha.id) setAberta(ficha);
              })
              .catch(tratar)
          }
        />
      ) : (
        <FilaDeFichas
          fichas={fichas}
          aoSelecionar={(id) => api.buscarFicha(id).then(setAberta).catch(tratar)}
        />
      )}
    </main>
  );
}
