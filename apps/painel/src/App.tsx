import type {
  FichaDetalheDto,
  FichaResumoDto,
  RequisitoDto,
  UsuarioDto,
} from '@produdoc/contratos';
import { useCallback, useEffect, useRef, useState } from 'react';
import logo from '../../../docs/identidade-visual/logo-produdoc.png';
import { LogOut, Plus } from 'lucide-react';
import { CaixaDeLeads } from './componentes/CaixaDeLeads';
import { CatalogoChecklist } from './componentes/CatalogoChecklist';
import { FichaDaFamilia } from './componentes/FichaDaFamilia';
import { FilaDeFichas } from './componentes/FilaDeFichas';
import { FiltroDePendencias } from './componentes/FiltroDePendencias';
import { mensagemDeConclusao, NovaFicha } from './componentes/NovaFicha';
import { Navegacao, type Vista } from './componentes/Navegacao';
import { TelaDeEntrada } from './componentes/TelaDeEntrada';
import {
  ErroDaApi,
  sessaoExpirou,
  type ClienteApi,
  type FiltroDaFila,
} from './servicos/cliente-api';

interface Props {
  api: ClienteApi;
  loginsDeDemonstracao?: readonly string[];
  /** Ficha a abrir assim que houver sessão (link `?ficha=<id>`, usado pelo painel de debug). */
  fichaInicial?: string | null;
}

export function App({ api, loginsDeDemonstracao, fichaInicial }: Props) {
  const [usuario, setUsuario] = useState<UsuarioDto | null | undefined>(undefined);
  const [filtro, setFiltro] = useState<FiltroDaFila>({});
  const [requisitosDoFiltro, setRequisitosDoFiltro] = useState<RequisitoDto[]>([]);
  /** Fila carregada e o filtro a que ela responde; `fichas: null` é consulta que falhou. */
  const [fila, setFila] = useState<{
    filtro: FiltroDaFila;
    fichas: FichaResumoDto[] | null;
  } | null>(null);
  // Só a resposta da consulta mais recente vale (troca de filtro ou de usuário).
  const pedidoDaFila = useRef(0);
  const limparFila = useCallback(() => {
    pedidoDaFila.current += 1;
    setFiltro({});
    setFila(null);
  }, []);
  const [vista, setVista] = useState<Vista>('fichas');
  const [recolhida, setRecolhida] = useState(() => {
    try {
      return window.localStorage.getItem('produdoc.menu-recolhido') === '1';
    } catch {
      return false;
    }
  });
  const alternarMenu = () =>
    setRecolhida((atual) => {
      try {
        window.localStorage.setItem('produdoc.menu-recolhido', atual ? '0' : '1');
      } catch {
        // Sem armazenamento (modo privado): o menu só não lembra a escolha.
      }
      return !atual;
    });
  const [aberta, setAbertaNoEstado] = useState<FichaDetalheDto | null>(null);
  // Id da ficha aberta agora: resposta que chega depois de o usuário voltar ou abrir outra ficha é descartada.
  const abertaId = useRef<string | null>(null);
  const setAberta = useCallback((ficha: FichaDetalheDto | null) => {
    abertaId.current = ficha?.id ?? null;
    setAbertaNoEstado(ficha);
  }, []);
  /** Muda a cada ficha pedida na fila e a cada troca de tela: só a resposta mais recente abre. */
  const pedidoDeAbertura = useRef(0);
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  /** Ficha criada cujo convite ao WhatsApp não saiu; fica até enviar ou sair, mesmo se a sessão vencer. */
  const [convite, setConvite] = useState<{
    fichaId: string;
    nome: string;
    usuarioId: string;
  } | null>(null);

  const tratar = useCallback(
    (e: unknown, complemento?: string) => {
      if (sessaoExpirou(e)) {
        setUsuario(null);
        limparFila();
        setVista('fichas');
        setAberta(null);
        setCriando(false);
        setAviso(null);
        setErro(['Sua sessão terminou. Entre novamente.', complemento].filter(Boolean).join(' '));
        return;
      }
      setErro(e instanceof Error ? e.message : String(e));
    },
    [setAberta, limparFila],
  );

  const recarregar = useCallback(() => {
    const pedido = ++pedidoDaFila.current;
    return api.listarFichas(filtro).then(
      (fichas) => {
        if (pedido === pedidoDaFila.current) setFila({ filtro, fichas });
      },
      (e: unknown) => {
        if (pedido !== pedidoDaFila.current) return;
        // Se a fila deste filtro já estava na tela, ela fica; só o erro aparece.
        setFila((atual) => (atual?.filtro === filtro ? atual : { filtro, fichas: null }));
        tratar(e);
      },
    );
  }, [api, filtro, tratar]);

  useEffect(() => {
    api.usuarioAtual().then(setUsuario).catch(tratar);
  }, [api, tratar]);

  useEffect(() => {
    if (usuario) void recarregar();
  }, [usuario, recarregar]);

  useEffect(() => {
    if (usuario && fichaInicial) api.buscarFicha(fichaInicial).then(setAberta).catch(tratar);
  }, [api, usuario, fichaInicial, tratar]);

  const pendente = usuario && convite?.usuarioId === usuario.id ? convite : null;
  const textoDoAviso =
    aviso ??
    (pendente
      ? `A ficha de ${pendente.nome} foi criada, mas o convite ao WhatsApp não foi enviado.`
      : null);

  const reenviar = (c: NonNullable<typeof convite>) =>
    api
      .enviarBoasVindas(c.fichaId, true)
      .then(() => {
        setConvite(null);
        setAviso(`Boas-vindas enviadas a ${c.nome} pelo WhatsApp.`);
      })
      .catch((e: unknown) => {
        if (e instanceof ErroDaApi && e.codigo === 'BOAS_VINDAS_JA_ENVIADAS') {
          setConvite(null);
          setAviso(`As boas-vindas a ${c.nome} já tinham sido enviadas.`);
        } else if (sessaoExpirou(e)) {
          tratar(e, 'O convite ao WhatsApp ainda não foi enviado.');
        } else {
          const motivo = e instanceof Error ? e.message : String(e);
          setAviso(`Não foi possível enviar as boas-vindas a ${c.nome}: ${motivo}`);
        }
      });

  if (usuario === undefined) {
    return (
      <main className="pagina-de-entrada" aria-busy="true">
        <p role="status">Carregando…</p>
      </main>
    );
  }

  if (usuario === null) {
    return (
      <main className="pagina-de-entrada">
        <div className="cartao-de-entrada">
          <img className="logo-da-entrada" src={logo} alt="ProduDoc" />
          <h1>Produdoc — fichas das famílias</h1>
          {erro && <p role="status">{erro}</p>}
          <TelaDeEntrada
            loginsDeDemonstracao={loginsDeDemonstracao ?? []}
            aoEntrar={async (email, senha) => {
              setUsuario(await api.entrar(email, senha));
              setErro(null);
            }}
          />
        </div>
      </main>
    );
  }

  const aplicarRevisao = async (atualizacao: Promise<FichaDetalheDto>) => {
    try {
      const ficha = await atualizacao;
      if (abertaId.current === ficha.id) setAberta(ficha);
      setErro(null);
      return true;
    } catch (erro) {
      tratar(erro);
      return false;
    }
  };

  /** O catálogo preserva a ficha aberta; entrar ou sair da caixa de leads a fecha. */
  const irPara = (destino: Vista) => {
    pedidoDeAbertura.current += 1;
    if (destino === 'fichas' && vista === 'fichas' && abertaId.current) {
      // Já nas fichas, com uma ficha aberta: o item do menu leva de volta à fila.
      setAberta(null);
      setAviso(null);
      void recarregar();
      setErro(null);
      return;
    }
    if (destino === 'leads' || (vista === 'leads' && destino === 'fichas')) {
      setAberta(null);
      if (destino === 'fichas') void recarregar();
    }
    setVista(destino);
    setErro(null);
  };

  const iniciais = usuario.nome
    .split(/\s+/)
    .filter((p) => /^\p{L}/u.test(p))
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className="min-h-screen md:grid md:grid-cols-[auto_minmax(0,1fr)] md:grid-rows-[auto_1fr]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-pd-border bg-white px-4 py-2 md:col-start-2 md:px-6">
        <img className="block h-16 w-auto max-md:h-12" src={logo} alt="ProduDoc" />
        <div className="flex items-center gap-3 text-sm">
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-full bg-pd-green-soft text-sm font-semibold text-pd-green-dark"
          >
            {iniciais}
          </span>
          <p className="m-0 flex min-w-0 flex-col break-words leading-tight">
            <span className="font-medium text-pd-text">{usuario.nome}</span>
            <span className="text-xs text-pd-text-muted">{usuario.instituicaoId}</span>
          </p>
          <button
            type="button"
            className="inline-flex items-center gap-2"
            onClick={() => {
              api.sair();
              setUsuario(null);
              limparFila();
              setVista('fichas');
              setAberta(null);
              setCriando(false);
              setAviso(null);
              setConvite(null);
            }}
          >
            <LogOut className="size-4" aria-hidden />
            Sair
          </button>
        </div>
      </header>
      <aside
        className={`bg-pd-green-dark transition-[width] duration-200 motion-reduce:transition-none md:col-start-1 md:row-span-2 md:row-start-1 md:sticky md:top-0 md:h-screen ${
          recolhida ? 'md:w-[4.5rem]' : 'md:w-64'
        }`}
      >
        <Navegacao vista={vista} aoIr={irPara} recolhida={recolhida} aoAlternar={alternarMenu} />
      </aside>
      <main>
        {vista !== 'catalogo' && (vista === 'fichas' || aberta) && <h1>Fichas das famílias</h1>}
        {erro && <p role="alert">{erro}</p>}
        {textoDoAviso && <p role="status">{textoDoAviso}</p>}
        {pendente && (
          <p>
            <button type="button" onClick={() => reenviar(pendente)}>
              Tentar enviar as boas-vindas de novo
            </button>
          </p>
        )}
        {vista === 'catalogo' ? (
          <CatalogoChecklist
            api={api.catalogo}
            podeEditar={usuario.papel === 'administrador-da-instituicao'}
            aoFalhar={tratar}
          />
        ) : aberta ? (
          <FichaDaFamilia
            key={aberta.id}
            catalogo={api.catalogo}
            acoes={{ api: api.acoes, usuario, listarColegas: api.listarColegas }}
            impedimentos={api.impedimentos}
            aoFalhar={tratar}
            aoAjustar={(ficha) => {
              if (abertaId.current === ficha.id) setAberta(ficha);
              setErro(null);
            }}
            revisao={{
              salvar: (campo, valor, versao) =>
                aplicarRevisao(api.registrarDado(aberta.id, campo, valor, versao)),
              confirmar: (campo) => aplicarRevisao(api.confirmarDado(aberta.id, campo)),
              marcar: (campo) => aplicarRevisao(api.marcarParaPerguntar(aberta.id, campo)),
              ouvir: (campo) =>
                api.ouvirAudio(aberta.id, campo).catch((e: unknown) => {
                  if (!(e instanceof ErroDaApi && e.codigo === 'AUDIO_INDISPONIVEL')) tratar(e);
                  return undefined;
                }),
            }}
            ficha={aberta}
            usuarioId={usuario.id}
            {...(vista === 'leads' ? { rotuloDeVoltar: '← Voltar para os leads' } : {})}
            aoVoltar={() => {
              setAberta(null);
              setAviso(null);
              void recarregar();
            }}
            aoExportar={(formato) => api.exportarFicha(aberta.id, formato)}
            aoDevolverAoBot={() => {
              void api
                .devolverAoBot(aberta.id)
                .then((ficha) => {
                  if (abertaId.current === ficha.id) setAberta(ficha);
                  setErro(null);
                })
                .catch(tratar);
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
            aoAtualizar={(tipo, situacao, obs) => {
              setAviso(null);
              return api
                .atualizarDocumento(aberta.id, tipo, situacao, obs)
                .then((ficha) => {
                  if (abertaId.current !== ficha.id) return;
                  setAberta(ficha);
                  setErro(null);
                  if (ficha.avisoNaoEnviado) {
                    setAviso(
                      'A mudança foi salva, mas o aviso ao agricultor não foi enviado. ' +
                        'Avise a família pela resposta no fim da ficha ou por outro contato.',
                    );
                  }
                })
                .catch(tratar);
            }}
          />
        ) : vista === 'leads' ? (
          <CaixaDeLeads
            api={api}
            usuario={usuario}
            aoAbrir={setAberta}
            aoAgir={() => setErro(null)}
            aoFalhar={tratar}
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
                  const { ficha, boasVindas } = criada;
                  if (typeof boasVindas !== 'object') {
                    setConvite(null);
                  } else {
                    setConvite({
                      fichaId: ficha.id,
                      nome: ficha.nomeResponsavel,
                      usuarioId: usuario.id,
                    });
                    if (sessaoExpirou(boasVindas.causa)) {
                      tratar(
                        boasVindas.causa,
                        `A ficha de ${ficha.nomeResponsavel} foi criada, mas o convite ao WhatsApp não foi enviado.`,
                      );
                      return;
                    }
                  }
                  setAviso(mensagemDeConclusao(criada));
                  // Com filtro, a família nova poderia ficar escondida: limpar já recarrega a fila.
                  if (filtro.pendencia || filtro.situacaoDaPendencia) setFiltro({});
                  else void recarregar();
                }}
              />
            ) : (
              <p>
                <button
                  type="button"
                  className="primario inline-flex items-center gap-2"
                  onClick={() => {
                    setAviso(null);
                    setCriando(true);
                  }}
                >
                  <Plus className="size-4" aria-hidden />
                  Nova família
                </button>
              </p>
            )}
            <FiltroDePendencias
              api={api.catalogo}
              filtro={filtro}
              requisitos={requisitosDoFiltro}
              aoCarregar={setRequisitosDoFiltro}
              aoMudar={(novo) => {
                setErro(null);
                setFiltro(novo);
              }}
              aoFalhar={tratar}
            />
            {fila?.filtro !== filtro ? (
              <p aria-busy="true" role="status" className="vazio">
                Carregando a fila…
              </p>
            ) : fila.fichas === null ? (
              <p className="vazio">
                Não foi possível carregar a fila.{' '}
                <button
                  type="button"
                  onClick={() => {
                    setErro(null);
                    void recarregar();
                  }}
                >
                  Tentar de novo
                </button>
              </p>
            ) : (
              <FilaDeFichas
                fichas={fila.fichas}
                {...(filtro.pendencia || filtro.situacaoDaPendencia
                  ? { mensagemVazia: 'Nenhuma família com essa pendência.' }
                  : {})}
                aoSelecionar={(id) => {
                  const pedido = ++pedidoDeAbertura.current;
                  api
                    .buscarFicha(id)
                    .then((ficha) => pedido === pedidoDeAbertura.current && setAberta(ficha))
                    .catch(tratar);
                }}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
