import {
  EstadoDoImpedimentoSchema,
  OrigemDoImpedimentoSchema,
  TAMANHOS_MAXIMOS_DO_IMPEDIMENTO as MAXIMO,
  TipoDeImpedimentoSchema,
  type AlterarImpedimentoEntradaDto,
  type ColegaDto,
  type EstadoDoImpedimentoDto,
  type FichaDetalheDto,
  type ImpedimentoDto,
  type RegistrarImpedimentoEntradaDto,
  type UsuarioDto,
} from '@produdoc/contratos';
import { useEffect, useState, type FormEvent } from 'react';
import type { ClienteApiImpedimentos } from '../servicos/cliente-api';
import { Campo, errosDoFormulario, texto, type Erros } from './FormularioChecklist';
import { quando } from './LinhaDoTempo';
import {
  ROTULO_ESTADO_DO_IMPEDIMENTO,
  ROTULO_ORIGEM_DO_IMPEDIMENTO,
  ROTULO_PRONTIDAO_DOCUMENTAL,
  ROTULO_TIPO_DE_IMPEDIMENTO,
} from './rotulos';
import { nomeDaPessoa } from './useColegas';

interface Props {
  ficha: FichaDetalheDto;
  usuario: UsuarioDto;
  api: ClienteApiImpedimentos;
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
const PROXIMOS_ESTADOS: Record<EstadoDoImpedimentoDto, readonly EstadoDoImpedimentoDto[]> = {
  'a-avaliar': ['ativo', 'resolvido', 'descartado'],
  ativo: ['a-avaliar', 'resolvido', 'descartado'],
  resolvido: ['a-avaliar', 'ativo'],
  descartado: ['a-avaliar', 'ativo'],
};

/** Um formulário por vez: novo impedimento, edição ou mudança de estado. */
type Formulario = 'novo' | { editar: string } | { estado: string };

const aoEnviar = (acao: (dados: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  acao(new FormData(e.currentTarget));
};

/**
 * Impedimentos além da documentação (#76): garantia, valor disponível, análise pendente. É um
 * registro do que foi informado e de quem informou; nada aqui decide o crédito nem muda a situação
 * dos documentos.
 */
export function ImpedimentosDaFicha({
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

  const todos = ficha.impedimentos ?? [];
  const abertos = todos.filter((i) => i.estado === 'a-avaliar' || i.estado === 'ativo');
  const fechados = todos.filter((i) => i.estado === 'resolvido' || i.estado === 'descartado');
  const resumo = ficha.resumoDeImpedimentos;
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

  const registrar = (dados: FormData) => {
    const justificativa = texto(dados, 'justificativa');
    const estadoInicial = texto(dados, 'estado');
    const entrada: RegistrarImpedimentoEntradaDto = {
      tipo: TipoDeImpedimentoSchema.parse(dados.get('tipo')),
      origem: OrigemDoImpedimentoSchema.parse(dados.get('origem')),
      proximoPasso: texto(dados, 'proximoPasso'),
      responsavelId: texto(dados, 'responsavelId'),
      ...(estadoInicial === 'a-avaliar' || estadoInicial === 'ativo'
        ? { estado: estadoInicial }
        : {}),
      ...(justificativa ? { justificativa } : {}),
    };
    void enviar(() => api.registrar(ficha.id, entrada));
  };

  const editar = (dados: FormData, atual: ImpedimentoDto) => {
    const mudancas: AlterarImpedimentoEntradaDto = {
      ...(texto(dados, 'responsavelId') !== atual.responsavelId
        ? { responsavelId: texto(dados, 'responsavelId') }
        : {}),
      ...(texto(dados, 'proximoPasso') !== atual.proximoPasso
        ? { proximoPasso: texto(dados, 'proximoPasso') }
        : {}),
    };
    if (Object.keys(mudancas).length === 0) abrir();
    else void enviar(() => api.alterar(ficha.id, atual.id, mudancas));
  };

  const detalhes = (i: ImpedimentoDto) => (
    <>
      <h4>{ROTULO_TIPO_DE_IMPEDIMENTO[i.tipo]}</h4>
      <p>
        Estado: <span className="selo-cadastral">{ROTULO_ESTADO_DO_IMPEDIMENTO[i.estado]}</span>
      </p>
      <p>Origem: {ROTULO_ORIGEM_DO_IMPEDIMENTO[i.origem]}</p>
      {i.justificativa && <p>Justificativa: {i.justificativa}</p>}
      <p>Responsável: {nomeDe(i.responsavelId)}</p>
      <p>Próximo passo: {i.proximoPasso}</p>
      <p>
        Registrado por {nomeDe(i.criadoPor)} em {quando(i.criadoEm)}
      </p>
    </>
  );

  const formularioDeEstado = (i: ImpedimentoDto) => (
    <FormularioDeEstado
      impedimento={i}
      erros={erros}
      ocupado={ocupado}
      aoCancelar={() => abrir()}
      aoRegistrar={(entrada) => void enviar(() => api.mudarEstado(ficha.id, i.id, entrada))}
    />
  );
  const formularioDoImpedimento = (i?: ImpedimentoDto) => (
    <FormularioDoImpedimento
      {...(i ? { impedimento: i } : {})}
      usuario={usuario}
      colegas={colegas}
      colegasIndisponiveis={colegasIndisponiveis}
      erros={erros}
      ocupado={ocupado}
      aoCancelar={() => abrir()}
      aoSalvar={(dados) => (i ? editar(dados, i) : registrar(dados))}
    />
  );
  const editando = typeof formulario === 'object' && 'editar' in formulario ? formulario : null;
  const mudando = typeof formulario === 'object' && 'estado' in formulario ? formulario : null;

  return (
    <section className="impedimentos-da-ficha" aria-labelledby="titulo-dos-impedimentos">
      <h3 id="titulo-dos-impedimentos">Impedimentos além da documentação</h3>
      <p>
        Prontidão documental não é liberação de crédito: a decisão sobre o crédito é da instituição.
        Estes registros mostram o que foi informado e por quem; não aprovam nem recusam nada e não
        mudam a situação dos documentos.
      </p>
      {resumo && (
        <p role="status">
          Prontidão documental: {ROTULO_PRONTIDAO_DOCUMENTAL[resumo.prontidaoDocumental]}.{' '}
          {resumo.atendimentoImpedido
            ? 'Atendimento impedido: há impedimento ativo.'
            : 'Nenhum impedimento ativo.'}
        </p>
      )}
      {semInstituicao && (
        <p>
          Esta ficha ainda está na fila geral: os impedimentos podem ser registrados depois que a
          sua instituição assumir o atendimento.
        </p>
      )}
      {!semInstituicao && leadDeColega && (
        <p>
          Este lead está com outra pessoa da instituição: só ela ou o administrador registra
          impedimentos.
        </p>
      )}
      {abertos.length === 0 ? (
        <p>Nenhum impedimento aberto.</p>
      ) : (
        <ul aria-label="Impedimentos abertos">
          {abertos.map((i) => (
            <li key={i.id}>
              {detalhes(i)}
              {editando?.editar === i.id
                ? formularioDoImpedimento(i)
                : mudando?.estado === i.id
                  ? formularioDeEstado(i)
                  : podeRegistrar && (
                      <p>
                        <button
                          type="button"
                          disabled={formulario !== undefined}
                          onClick={() => abrir({ estado: i.id })}
                        >
                          Atualizar estado
                        </button>{' '}
                        <button
                          type="button"
                          disabled={formulario !== undefined}
                          onClick={() => abrir({ editar: i.id })}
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
        (formulario === 'novo' ? (
          formularioDoImpedimento()
        ) : (
          <p>
            <button type="button" disabled={formulario !== undefined} onClick={() => abrir('novo')}>
              Novo impedimento
            </button>
          </p>
        ))}
      {fechados.length > 0 && (
        <details>
          <summary>Impedimentos fechados ({fechados.length})</summary>
          <ul aria-label="Impedimentos fechados">
            {fechados.map((i) => (
              <li key={i.id}>
                {detalhes(i)}
                {i.fechamento && (
                  <>
                    <p>
                      {ROTULO_ESTADO_DO_IMPEDIMENTO[i.fechamento.estado]} por{' '}
                      {nomeDe(i.fechamento.por)} em {quando(i.fechamento.em)}, informado por{' '}
                      {ROTULO_ORIGEM_DO_IMPEDIMENTO[i.fechamento.origem].toLowerCase()}
                    </p>
                    <p>Retorno ou motivo: {i.fechamento.justificativa}</p>
                  </>
                )}
                {mudando?.estado === i.id
                  ? formularioDeEstado(i)
                  : podeRegistrar && (
                      <p>
                        <button
                          type="button"
                          disabled={formulario !== undefined}
                          onClick={() => abrir({ estado: i.id })}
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

interface PropsDoFormulario {
  /** Sem valor: impedimento novo. */
  impedimento?: ImpedimentoDto;
  usuario: UsuarioDto;
  colegas: readonly ColegaDto[];
  colegasIndisponiveis: boolean;
  erros: Erros;
  ocupado: boolean;
  aoSalvar: (dados: FormData) => void;
  aoCancelar: () => void;
}

function FormularioDoImpedimento(props: PropsDoFormulario) {
  const { impedimento, usuario, colegas, erros } = props;
  const administra = usuario.papel === 'administrador-da-instituicao';
  const [tipo, setTipo] = useState('');
  // Intermediário só se põe como responsável; quem já responde continua na lista.
  const outros = administra ? colegas.filter((c) => c.id !== usuario.id).map((c) => c.id) : [];
  const atual =
    impedimento && impedimento.responsavelId !== usuario.id ? [impedimento.responsavelId] : [];
  const responsaveis = [...new Set([usuario.id, ...atual, ...outros])];
  const nome = (id: string) => nomeDaPessoa(id, usuario, colegas);
  const titulo = impedimento ? 'Editar impedimento' : 'Novo impedimento';

  return (
    <form
      className="formulario-do-impedimento"
      aria-label={titulo}
      onSubmit={aoEnviar(props.aoSalvar)}
    >
      <fieldset disabled={props.ocupado}>
        <legend>{titulo}</legend>
        <p>Escreva só o necessário. CPF digitado aqui é mascarado.</p>
        {administra && props.colegasIndisponiveis && (
          <p role="status">
            Não foi possível carregar a lista de colegas. Por enquanto só aparecem você e quem já
            responde pelo impedimento como responsável.
          </p>
        )}
        {!impedimento && (
          <>
            <Campo
              rotulo="Tipo"
              erro={erros.tipo}
              controle={(p) => (
                <select
                  {...p}
                  name="tipo"
                  required
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                >
                  <option value="">Escolha o tipo</option>
                  {TipoDeImpedimentoSchema.options.map((t) => (
                    <option key={t} value={t}>
                      {ROTULO_TIPO_DE_IMPEDIMENTO[t]}
                    </option>
                  ))}
                </select>
              )}
            />
            <Campo
              rotulo="Origem da informação"
              erro={erros.origem}
              controle={(p) => <SeletorDeOrigem {...p} />}
            />
            <Campo
              rotulo="Estado inicial"
              erro={erros.estado}
              controle={(p) => (
                <select {...p} name="estado" defaultValue="">
                  <option value="">
                    Padrão (ativo se for retorno da instituição, senão a avaliar)
                  </option>
                  <option value="a-avaliar">{ROTULO_ESTADO_DO_IMPEDIMENTO['a-avaliar']}</option>
                  <option value="ativo">{ROTULO_ESTADO_DO_IMPEDIMENTO.ativo}</option>
                </select>
              )}
            />
            <Campo
              rotulo={tipo === 'outro' ? 'Justificativa' : 'Justificativa (opcional)'}
              erro={erros.justificativa}
              controle={(p) => (
                <textarea
                  {...p}
                  name="justificativa"
                  required={tipo === 'outro'}
                  rows={3}
                  maxLength={MAXIMO.justificativa}
                />
              )}
            />
          </>
        )}
        <Campo
          rotulo="Responsável"
          erro={erros.responsavelId}
          controle={(p) => (
            <select
              {...p}
              name="responsavelId"
              defaultValue={impedimento?.responsavelId ?? usuario.id}
            >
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
              defaultValue={impedimento?.proximoPasso}
            />
          )}
        />
      </fieldset>
      <p>
        <button type="submit" disabled={props.ocupado}>
          {impedimento ? 'Salvar' : 'Registrar impedimento'}
        </button>{' '}
        <button type="button" disabled={props.ocupado} onClick={props.aoCancelar}>
          Cancelar
        </button>
      </p>
    </form>
  );
}

function SeletorDeOrigem(props: {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby'?: string;
}) {
  return (
    <select {...props} name="origem" required defaultValue="">
      <option value="">Escolha a origem</option>
      {OrigemDoImpedimentoSchema.options.map((o) => (
        <option key={o} value={o}>
          {ROTULO_ORIGEM_DO_IMPEDIMENTO[o]}
        </option>
      ))}
    </select>
  );
}

interface PropsDoEstado {
  impedimento: ImpedimentoDto;
  erros: Erros;
  ocupado: boolean;
  aoRegistrar: (entrada: {
    estado: EstadoDoImpedimentoDto;
    origem: ImpedimentoDto['origem'];
    justificativa?: string;
  }) => void;
  aoCancelar: () => void;
}

function FormularioDeEstado({
  impedimento,
  erros,
  ocupado,
  aoRegistrar,
  aoCancelar,
}: PropsDoEstado) {
  const [estado, setEstado] = useState('');
  const fecha = estado === 'resolvido' || estado === 'descartado';
  const reabre = impedimento.estado === 'resolvido' || impedimento.estado === 'descartado';
  const titulo = reabre ? 'Reabrir impedimento' : 'Atualizar estado';
  return (
    <form
      className="formulario-do-impedimento"
      aria-label={titulo}
      onSubmit={aoEnviar((dados) => {
        const justificativa = texto(dados, 'justificativa');
        aoRegistrar({
          estado: EstadoDoImpedimentoSchema.parse(estado),
          origem: OrigemDoImpedimentoSchema.parse(dados.get('origem')),
          ...(justificativa ? { justificativa } : {}),
        });
      })}
    >
      <fieldset disabled={ocupado}>
        <legend>{titulo}</legend>
        <Campo
          rotulo="Novo estado"
          erro={erros.estado}
          controle={(p) => (
            <select {...p} required value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="">Escolha o novo estado</option>
              {PROXIMOS_ESTADOS[impedimento.estado].map((s) => (
                <option key={s} value={s}>
                  {ROTULO_ESTADO_DO_IMPEDIMENTO[s]}
                </option>
              ))}
            </select>
          )}
        />
        <Campo
          rotulo="Origem da informação"
          erro={erros.origem}
          controle={(p) => <SeletorDeOrigem {...p} />}
        />
        <Campo
          rotulo={fecha ? 'Retorno ou motivo' : 'Retorno ou motivo (opcional)'}
          erro={erros.justificativa}
          controle={(p) => (
            <textarea
              {...p}
              name="justificativa"
              required={fecha}
              rows={3}
              maxLength={MAXIMO.justificativa}
            />
          )}
        />
        <p>
          O registro anterior continua no histórico. Mudar o estado não altera os documentos nem
          decide o crédito.
        </p>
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
