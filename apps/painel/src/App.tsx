import type { FichaDetalheDto, FichaResumoDto, UsuarioDto } from '@produdoc/contratos';
import { useCallback, useEffect, useState } from 'react';
import { FichaDaFamilia } from './componentes/FichaDaFamilia';
import { FilaDeFichas } from './componentes/FilaDeFichas';
import { mensagemDeConclusao, NovaFicha } from './componentes/NovaFicha';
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
  const [aberta, setAberta] = useState<FichaDetalheDto | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const tratar = useCallback((e: unknown) => {
    if (sessaoExpirou(e)) {
      setUsuario(null);
      setAberta(null);
      setCriando(false);
      setAviso(null);
      setErro('Sua sessão terminou. Entre novamente.');
      return;
    }
    setErro(e instanceof Error ? e.message : String(e));
  }, []);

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
              setCriando(false);
              setAviso(null);
            }}
          >
            Sair
          </button>
        </p>
      </header>
      {erro && <p role="alert">{erro}</p>}
      {aviso && <p role="status">{aviso}</p>}
      {aberta ? (
        <FichaDaFamilia
          ficha={aberta}
          aoVoltar={() => {
            setAberta(null);
            void recarregar();
          }}
          aoAtualizar={(tipo, situacao, obs) =>
            api.atualizarDocumento(aberta.id, tipo, situacao, obs).then(setAberta).catch(tratar)
          }
        />
      ) : (
        <>
          {criando ? (
            <NovaFicha
              api={api}
              aoCancelar={() => setCriando(false)}
              aoFalhar={tratar}
              aoConcluir={(criada) => {
                setCriando(false);
                setAviso(mensagemDeConclusao(criada));
                void recarregar();
              }}
            />
          ) : (
            <p>
              <button
                type="button"
                onClick={() => {
                  setAviso(null);
                  setCriando(true);
                }}
              >
                Nova família
              </button>
            </p>
          )}
          <FilaDeFichas
            fichas={fichas}
            aoSelecionar={(id) => api.buscarFicha(id).then(setAberta).catch(tratar)}
          />
        </>
      )}
    </main>
  );
}
