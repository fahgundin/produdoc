import {
  DependenciaDaAcaoSchema,
  EstadoDaAcaoSchema,
  TAMANHOS_MAXIMOS_DA_ACAO as MAXIMO,
  type AcaoDeRegularizacaoDto,
  type AlterarAcaoEntradaDto,
  type ColegaDto,
  type CriarAcaoEntradaDto,
  type EstadoDaAcaoDto,
  type FichaDetalheDto,
  type ItemDoChecklistDto,
  type UsuarioDto,
} from '@produdoc/contratos';
import { useEffect, useState, type FormEvent } from 'react';
import type { ClienteApiAcoes } from '../servicos/cliente-api';
import { Campo, errosDoFormulario, texto, type Erros } from './FormularioChecklist';
import { quando } from './LinhaDoTempo';
import { dataCurta, ROTULO_DEPENDENCIA, ROTULO_ESTADO_DA_ACAO, ROTULO_SITUACAO } from './rotulos';
import { nomeDaPessoa } from './useColegas';

interface Props {
  ficha: FichaDetalheDto;
  usuario: UsuarioDto;
  api: ClienteApiAcoes;
  /** Pessoas da instituição (carregadas pela ficha); vazia se ainda não vieram ou se falharam. */
  colegas: readonly ColegaDto[];
  /** A lista não pôde ser carregada: a tela usa o id e só oferece quem já se conhece. */
  colegasIndisponiveis: boolean;
  /** Um formulário abriu e escolher o responsável pode precisar da lista. */
  aoPrecisarDeColegas: () => void;
  aoAlterar: (ficha: FichaDetalheDto) => void;
  aoFalhar: (erro: unknown) => void;
}

/** Para onde cada estado pode ir (a API é quem recusa; aqui é só o que se oferece). */
const PROXIMOS_ESTADOS: Record<EstadoDaAcaoDto, readonly EstadoDaAcaoDto[]> = {
  'a-iniciar': ['em-andamento', 'aguardando-orgao', 'concluida'],
  'em-andamento': ['aguardando-orgao', 'concluida'],
  'aguardando-orgao': ['em-andamento', 'concluida'],
  concluida: ['em-andamento', 'aguardando-orgao'],
};

const OPCIONAIS = ['acompanharEm', 'orgao', 'protocolo', 'dataDoProtocolo'] as const;

/** Um formulário por vez: nova ação, edição ou mudança de estado. */
type Formulario = 'nova' | { editar: string } | { estado: string };

/** O que está sendo feito para resolver cada pendência (#57). Não muda a situação do documento. */
export function AcoesDeRegularizacao({
  ficha,
  usuario,
  api,
  colegas,
  colegasIndisponiveis,
  aoPrecisarDeColegas,
  aoAlterar,
  aoFalhar,
}: Props) {
  const [formulario, setFormulario] = useState<Formulario>();
  const [erros, setErros] = useState<Erros>({});
  const [ocupado, setOcupado] = useState(false);

  const acoes = ficha.acoes ?? [];
  const abertas = acoes.filter((a) => a.estado !== 'concluida');
  const concluidas = acoes.filter((a) => a.estado === 'concluida');
  const pendencias = ficha.checklist.itens.filter((i) => !i.dispensa && i.situacao !== 'conferido');
  const administra = usuario.papel === 'administrador-da-instituicao';
  // As mesmas regras da API: ficha da instituição e, em lead com dono, só ele ou o administrador.
  const semInstituicao = ficha.instituicaoId !== usuario.instituicaoId;
  const leadDeColega =
    ficha.etapa === 'novo-lead' &&
    ficha.intermediarioId !== null &&
    ficha.intermediarioId !== usuario.id &&
    !administra;
  const podeRegistrar = !semInstituicao && !leadDeColega;

  const formularioAberto = formulario !== undefined;
  useEffect(() => {
    if (formularioAberto) aoPrecisarDeColegas();
  }, [formularioAberto, aoPrecisarDeColegas]);

  const nomeDe = (id: string) => nomeDaPessoa(id, usuario, colegas);
  const dependencia = (a: AcaoDeRegularizacaoDto) => {
    if (a.dependeDe === 'instituicao') return `Instituição (${nomeDe(a.responsavelId)})`;
    if (a.dependeDe === 'orgao' && a.orgao) return `Órgão (${a.orgao})`;
    return ROTULO_DEPENDENCIA[a.dependeDe];
  };

  const abrir = (novo?: Formulario) => {
    setErros({});
    setFormulario(novo);
  };
  const enviar = async (operacao: () => Promise<FichaDetalheDto>) => {
    setOcupado(true);
    setErros({});
    try {
      aoAlterar(await operacao());
      setFormulario(undefined);
    } catch (erro) {
      setErros(errosDoFormulario(erro, aoFalhar));
    } finally {
      setOcupado(false);
    }
  };

  const salvar = (dados: FormData, acao?: AcaoDeRegularizacaoDto) => {
    const campos = {
      descricao: texto(dados, 'descricao'),
      proximoPasso: texto(dados, 'proximoPasso'),
      responsavelId: texto(dados, 'responsavelId'),
    };
    // Campo desabilitado não vem no formulário: a dependência de quem aguarda órgão não se envia.
    const dependeDe = dados.has('dependeDe')
      ? DependenciaDaAcaoSchema.parse(dados.get('dependeDe'))
      : undefined;
    if (!acao) {
      const entrada: CriarAcaoEntradaDto = {
        itemId: texto(dados, 'itemId'),
        ...campos,
        ...(dependeDe ? { dependeDe } : {}),
        ...Object.fromEntries(
          OPCIONAIS.flatMap((c) => (texto(dados, c) ? [[c, texto(dados, c)]] : [])),
        ),
      };
      void enviar(() => api.criar(ficha.id, entrada));
      return;
    }
    const mudancas: AlterarAcaoEntradaDto = {
      ...Object.fromEntries(
        Object.entries(campos).filter(([c, v]) => v !== acao[c as 'descricao']),
      ),
      ...(dependeDe && dependeDe !== acao.dependeDe ? { dependeDe } : {}),
      ...Object.fromEntries(
        OPCIONAIS.flatMap((c) => {
          const novo = texto(dados, c) || null;
          return novo === acao[c] ? [] : [[c, novo]];
        }),
      ),
    };
    if (Object.keys(mudancas).length === 0) abrir();
    else void enviar(() => api.alterar(ficha.id, acao.id, mudancas));
  };

  const detalhes = (a: AcaoDeRegularizacaoDto) => {
    const item = ficha.checklist.itens.find((i) => i.id === a.itemId);
    return (
      <>
        <h4>{item?.nome ?? a.itemId}</h4>
        {item && <p>Documento: {item.dispensa ? 'Dispensado' : ROTULO_SITUACAO[item.situacao]}</p>}
        <p>{a.descricao}</p>
        <p>
          Estado: <span className="selo-cadastral">{ROTULO_ESTADO_DA_ACAO[a.estado]}</span>
        </p>
      </>
    );
  };
  const registro = (a: AcaoDeRegularizacaoDto) => (
    <>
      <p>Responsável: {nomeDe(a.responsavelId)}</p>
      {a.orgao && <p>Órgão: {a.orgao}</p>}
      {a.protocolo && <p>Protocolo: {a.protocolo}</p>}
      {a.dataDoProtocolo && <p>Data do protocolo: {dataCurta(a.dataDoProtocolo)}</p>}
    </>
  );
  const mudancaDeEstado = (a: AcaoDeRegularizacaoDto) => (
    <FormularioDeEstado
      acao={a}
      erros={erros}
      ocupado={ocupado}
      aoCancelar={() => abrir()}
      aoRegistrar={(estado, justificativa) =>
        void enviar(() =>
          api.mudarEstado(ficha.id, a.id, {
            estado,
            ...(justificativa ? { justificativa } : {}),
          }),
        )
      }
    />
  );
  const formularioDaAcao = (a?: AcaoDeRegularizacaoDto) => (
    <FormularioDaAcao
      {...(a ? { acao: a } : {})}
      pendencias={pendencias}
      usuario={usuario}
      colegas={colegas}
      colegasIndisponiveis={colegasIndisponiveis}
      erros={erros}
      ocupado={ocupado}
      aoCancelar={() => abrir()}
      aoSalvar={(dados) => salvar(dados, a)}
    />
  );
  const editando = typeof formulario === 'object' && 'editar' in formulario ? formulario : null;
  const mudando = typeof formulario === 'object' && 'estado' in formulario ? formulario : null;

  return (
    <section className="acoes-de-regularizacao" aria-labelledby="titulo-das-acoes">
      <h3 id="titulo-das-acoes">Ações de regularização</h3>
      {semInstituicao && (
        <p>
          Esta ficha ainda está na fila geral: as ações podem ser registradas depois que a sua
          instituição assumir o atendimento.
        </p>
      )}
      {!semInstituicao && leadDeColega && (
        <p>
          Este lead está com outra pessoa da instituição: só ela ou o administrador registra ações.
        </p>
      )}
      {abertas.length === 0 ? (
        <p>Nenhuma ação aberta.</p>
      ) : (
        <ul aria-label="Ações abertas">
          {abertas.map((a) => (
            <li key={a.id}>
              {detalhes(a)}
              <p>
                Depende de: <strong>{dependencia(a)}</strong>
              </p>
              <p>Próximo passo: {a.proximoPasso}</p>
              {a.acompanharEm && <p>Acompanhar em: {dataCurta(a.acompanharEm)}</p>}
              {registro(a)}
              {editando?.editar === a.id
                ? formularioDaAcao(a)
                : mudando?.estado === a.id
                  ? mudancaDeEstado(a)
                  : podeRegistrar && (
                      <p>
                        <button
                          type="button"
                          disabled={formulario !== undefined}
                          onClick={() => abrir({ estado: a.id })}
                        >
                          Atualizar andamento
                        </button>{' '}
                        <button
                          type="button"
                          disabled={formulario !== undefined}
                          onClick={() => abrir({ editar: a.id })}
                        >
                          Editar
                        </button>
                      </p>
                    )}
            </li>
          ))}
        </ul>
      )}
      {podeRegistrar &&
        (formulario === 'nova' ? (
          formularioDaAcao()
        ) : pendencias.length === 0 ? (
          <p>Não há pendência no checklist para abrir uma ação.</p>
        ) : (
          <p>
            <button type="button" disabled={formulario !== undefined} onClick={() => abrir('nova')}>
              Nova ação
            </button>
          </p>
        ))}
      {concluidas.length > 0 && (
        <details>
          <summary>Ações concluídas ({concluidas.length})</summary>
          <ul aria-label="Ações concluídas">
            {concluidas.map((a) => (
              <li key={a.id}>
                {detalhes(a)}
                {a.conclusao && (
                  <>
                    <p>
                      Concluída por {nomeDe(a.conclusao.por)} em {quando(a.conclusao.em)}
                    </p>
                    <p>Justificativa: {a.conclusao.justificativa}</p>
                  </>
                )}
                {registro(a)}
                {mudando?.estado === a.id
                  ? mudancaDeEstado(a)
                  : podeRegistrar && (
                      <p>
                        <button
                          type="button"
                          disabled={formulario !== undefined}
                          onClick={() => abrir({ estado: a.id })}
                        >
                          Reabrir
                        </button>
                      </p>
                    )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

const aoEnviar = (acao: (dados: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  acao(new FormData(e.currentTarget));
};

interface PropsDoFormulario {
  /** Sem valor: ação nova. */
  acao?: AcaoDeRegularizacaoDto;
  pendencias: ItemDoChecklistDto[];
  usuario: UsuarioDto;
  colegas: readonly ColegaDto[];
  colegasIndisponiveis: boolean;
  erros: Erros;
  ocupado: boolean;
  aoSalvar: (dados: FormData) => void;
  aoCancelar: () => void;
}

function FormularioDaAcao(props: PropsDoFormulario) {
  const { acao, usuario, colegas, erros } = props;
  const administra = usuario.papel === 'administrador-da-instituicao';
  // Intermediário só se põe como responsável; quem já responde pela ação continua na lista.
  const outros = administra ? colegas.filter((c) => c.id !== usuario.id).map((c) => c.id) : [];
  const atual = acao && acao.responsavelId !== usuario.id ? [acao.responsavelId] : [];
  const responsaveis = [...new Set([usuario.id, ...atual, ...outros])];
  const nome = (id: string) => nomeDaPessoa(id, usuario, colegas);
  const aguardandoOrgao = acao?.estado === 'aguardando-orgao';
  const titulo = acao ? 'Editar ação' : 'Nova ação';

  return (
    <form className="formulario-da-acao" aria-label={titulo} onSubmit={aoEnviar(props.aoSalvar)}>
      <fieldset disabled={props.ocupado}>
        <legend>{titulo}</legend>
        <p>Escreva só o necessário. CPF digitado aqui é mascarado.</p>
        {administra && props.colegasIndisponiveis && (
          <p role="status">
            Não foi possível carregar a lista de colegas. Por enquanto só aparecem você e quem já
            responde pela ação como responsável.
          </p>
        )}
        {!acao && (
          <Campo
            rotulo="Pendência"
            erro={erros.itemId}
            controle={(p) => (
              <select {...p} name="itemId" required defaultValue="">
                <option value="">Escolha a pendência</option>
                {props.pendencias.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nome}
                  </option>
                ))}
              </select>
            )}
          />
        )}
        <Campo
          rotulo="Descrição"
          erro={erros.descricao}
          controle={(p) => (
            <textarea
              {...p}
              name="descricao"
              required
              rows={2}
              maxLength={MAXIMO.descricao}
              defaultValue={acao?.descricao}
            />
          )}
        />
        <Campo
          rotulo="Responsável"
          erro={erros.responsavelId}
          controle={(p) => (
            <select {...p} name="responsavelId" defaultValue={acao?.responsavelId ?? usuario.id}>
              {responsaveis.map((id) => (
                <option key={id} value={id}>
                  {nome(id)}
                </option>
              ))}
            </select>
          )}
        />
        <Campo
          rotulo="Próximo passo"
          erro={erros.proximoPasso}
          controle={(p) => (
            <input
              {...p}
              name="proximoPasso"
              required
              maxLength={MAXIMO.proximoPasso}
              defaultValue={acao?.proximoPasso}
            />
          )}
        />
        <Campo
          rotulo="De quem depende a próxima providência"
          erro={erros.dependeDe}
          controle={(p) => (
            <select
              {...p}
              name="dependeDe"
              disabled={aguardandoOrgao}
              defaultValue={acao?.dependeDe ?? 'instituicao'}
            >
              {DependenciaDaAcaoSchema.options.map((d) => (
                <option key={d} value={d}>
                  {ROTULO_DEPENDENCIA[d]}
                </option>
              ))}
            </select>
          )}
        />
        <Campo
          rotulo="Acompanhar em (opcional)"
          erro={erros.acompanharEm}
          controle={(p) => (
            <input {...p} type="date" name="acompanharEm" defaultValue={acao?.acompanharEm ?? ''} />
          )}
        />
        <Campo
          rotulo="Órgão (opcional)"
          erro={erros.orgao}
          controle={(p) => (
            <input {...p} name="orgao" maxLength={MAXIMO.orgao} defaultValue={acao?.orgao ?? ''} />
          )}
        />
        <Campo
          rotulo="Protocolo (opcional)"
          erro={erros.protocolo}
          controle={(p) => (
            <input
              {...p}
              name="protocolo"
              maxLength={MAXIMO.protocolo}
              defaultValue={acao?.protocolo ?? ''}
            />
          )}
        />
        <Campo
          rotulo="Data do protocolo (opcional)"
          erro={erros.dataDoProtocolo}
          controle={(p) => (
            <input
              {...p}
              type="date"
              name="dataDoProtocolo"
              defaultValue={acao?.dataDoProtocolo ?? ''}
            />
          )}
        />
      </fieldset>
      <p>
        <button type="submit" disabled={props.ocupado}>
          Salvar ação
        </button>{' '}
        <button type="button" disabled={props.ocupado} onClick={props.aoCancelar}>
          Cancelar
        </button>
      </p>
    </form>
  );
}

interface PropsDoEstado {
  acao: AcaoDeRegularizacaoDto;
  erros: Erros;
  ocupado: boolean;
  aoRegistrar: (estado: EstadoDaAcaoDto, justificativa: string) => void;
  aoCancelar: () => void;
}

function FormularioDeEstado({ acao, erros, ocupado, aoRegistrar, aoCancelar }: PropsDoEstado) {
  const [estado, setEstado] = useState('');
  const conclui = estado === 'concluida';
  const titulo = acao.estado === 'concluida' ? 'Reabrir ação' : 'Atualizar andamento';
  return (
    <form
      className="formulario-da-acao"
      aria-label={titulo}
      onSubmit={aoEnviar((dados) =>
        aoRegistrar(EstadoDaAcaoSchema.parse(estado), texto(dados, 'justificativa')),
      )}
    >
      <fieldset disabled={ocupado}>
        <legend>{titulo}</legend>
        <Campo
          rotulo="Novo estado"
          erro={erros.estado}
          controle={(p) => (
            <select {...p} required value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="">Escolha o novo estado</option>
              {PROXIMOS_ESTADOS[acao.estado].map((s) => (
                <option key={s} value={s}>
                  {ROTULO_ESTADO_DA_ACAO[s]}
                </option>
              ))}
            </select>
          )}
        />
        <Campo
          rotulo={conclui ? 'Justificativa ou evidência da conclusão' : 'Observação (opcional)'}
          erro={erros.justificativa}
          controle={(p) => (
            <textarea
              {...p}
              name="justificativa"
              required={conclui}
              rows={3}
              maxLength={MAXIMO.justificativa}
            />
          )}
        />
        {conclui && (
          <p>Concluir a ação não confere o documento nem atesta regularidade ambiental.</p>
        )}
      </fieldset>
      <p>
        <button type="submit" disabled={ocupado || !estado}>
          Registrar
        </button>{' '}
        <button type="button" disabled={ocupado} onClick={aoCancelar}>
          Cancelar
        </button>
      </p>
    </form>
  );
}
