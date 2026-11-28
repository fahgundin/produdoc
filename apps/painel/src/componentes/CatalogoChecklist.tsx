import {
  AtividadeProdutivaSchema,
  TipoDePosseSchema,
  type RequisitoDto,
  type RegraDeAplicabilidadeDto,
  type PrevisaoDeAplicabilidadeDto,
  type ModeloDeChecklistDto,
} from '@produdoc/contratos';
import { useEffect, useState } from 'react';
import type { ClienteApiCatalogo } from '../servicos/cliente-api';
import {
  Campo,
  CamposDoRequisito,
  colherRequisito,
  errosDoFormulario,
  texto,
  type Erros,
} from './FormularioChecklist';

type Falha = (erro: unknown) => void;
type Props = { api: ClienteApiCatalogo; podeEditar: boolean; aoFalhar: Falha };
const data = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' });
const lista = (valor: string) =>
  valor
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
const rascunhoDeRegra = (regra: RegraDeAplicabilidadeDto = {}) => ({
  tiposDePosse: regra.tiposDePosse ?? [],
  atividades: regra.atividades ?? [],
  ufs: regra.ufs?.join(', ') ?? '',
  municipios: regra.municipios?.join(', ') ?? '',
  linhasDeCredito: regra.linhasDeCredito?.join(', ') ?? '',
  areaMinimaHectares: String(regra.areaMinimaHectares ?? ''),
  areaMaximaHectares: String(regra.areaMaximaHectares ?? ''),
});
type Rascunho = ReturnType<typeof rascunhoDeRegra>;
const converter = (r: Rascunho): RegraDeAplicabilidadeDto => ({
  ...(r.tiposDePosse.length ? { tiposDePosse: r.tiposDePosse } : {}),
  ...(r.atividades.length ? { atividades: r.atividades } : {}),
  ...(lista(r.ufs).length ? { ufs: lista(r.ufs).map((uf) => uf.toUpperCase()) } : {}),
  ...(lista(r.municipios).length ? { municipios: lista(r.municipios) } : {}),
  ...(lista(r.linhasDeCredito).length ? { linhasDeCredito: lista(r.linhasDeCredito) } : {}),
  ...(r.areaMinimaHectares ? { areaMinimaHectares: Number(r.areaMinimaHectares) } : {}),
  ...(r.areaMaximaHectares ? { areaMaximaHectares: Number(r.areaMaximaHectares) } : {}),
});

function EditorDeRequisito({
  api,
  inicial,
  aoSalvar,
  aoVoltar,
  aoFalhar,
}: {
  api: ClienteApiCatalogo;
  inicial?: RequisitoDto | undefined;
  aoSalvar: (r: RequisitoDto) => void;
  aoVoltar: () => void;
  aoFalhar: Falha;
}) {
  const [regras, setRegras] = useState(() => inicial?.regras.map(rascunhoDeRegra) ?? []);
  const [previa, setPrevia] = useState<PrevisaoDeAplicabilidadeDto>();
  const [erros, setErros] = useState<Erros>({});
  const [ocupado, setOcupado] = useState(false);
  const executar = async (acao: () => Promise<void>) => {
    setOcupado(true);
    setErros({});
    try {
      await acao();
    } catch (erro) {
      setErros(errosDoFormulario(erro, aoFalhar));
    } finally {
      setOcupado(false);
    }
  };
  const atualizar = (proximas: Rascunho[]) => {
    setRegras(proximas);
    setPrevia(undefined);
  };
  return (
    <form
      className="entrada"
      aria-label="Requisito"
      onSubmit={(ev) => {
        ev.preventDefault();
        const { orgaoEmissor, validadeEmDias, ...campos } = colherRequisito(
          new FormData(ev.currentTarget),
        );
        const regrasDoFormulario = regras.map(converter);
        void executar(async () => {
          const salvo = inicial
            ? await api.salvarRequisito(inicial.id, {
                ...campos,
                orgaoEmissor: orgaoEmissor || null,
                validadeEmDias: validadeEmDias ?? null,
                regras: regrasDoFormulario,
              })
            : await api.salvarRequisito(undefined, {
                ...campos,
                ...(orgaoEmissor ? { orgaoEmissor } : {}),
                ...(validadeEmDias !== undefined ? { validadeEmDias } : {}),
                regras: regrasDoFormulario,
              });
          aoSalvar(salvo);
        });
      }}
    >
      <fieldset disabled={ocupado}>
        <legend>{inicial ? 'Editar requisito' : 'Novo requisito'}</legend>
        <CamposDoRequisito requisito={inicial} erros={erros} />
      </fieldset>
      <fieldset disabled={ocupado} aria-invalid={Boolean(erros.regras)}>
        <legend>Regras de aplicabilidade</legend>
        <p>
          Em cada regra, todos os critérios devem valer. Basta uma regra da lista para enquadrar a
          ficha. Sem regras, o requisito se aplica a todas as fichas do modelo.
        </p>
        {erros.regras && <p role="alert">{erros.regras}</p>}
        {regras.map((regra, i) => {
          const erroDoCampo = (campo: keyof Rascunho) => erros[`regras.${i}.${campo}`];
          const alterar = (mudanca: Partial<Rascunho>) =>
            atualizar(regras.map((r, indice) => (indice === i ? { ...r, ...mudanca } : r)));
          return (
            <fieldset key={i}>
              <legend>Regra {i + 1}</legend>
              <Campo
                rotulo="Tipos de posse"
                erro={erroDoCampo('tiposDePosse')}
                controle={(p) => (
                  <select
                    {...p}
                    multiple
                    value={regra.tiposDePosse}
                    onChange={(e) =>
                      alterar({
                        tiposDePosse: Array.from(e.currentTarget.selectedOptions, ({ value }) =>
                          TipoDePosseSchema.parse(value),
                        ),
                      })
                    }
                  >
                    {TipoDePosseSchema.options.map((opcao) => (
                      <option key={opcao}>{opcao}</option>
                    ))}
                  </select>
                )}
              />
              <Campo
                rotulo="Atividades"
                erro={erroDoCampo('atividades')}
                controle={(p) => (
                  <select
                    {...p}
                    multiple
                    value={regra.atividades}
                    onChange={(e) =>
                      alterar({
                        atividades: Array.from(e.currentTarget.selectedOptions, ({ value }) =>
                          AtividadeProdutivaSchema.parse(value),
                        ),
                      })
                    }
                  >
                    {AtividadeProdutivaSchema.options.map((opcao) => (
                      <option key={opcao}>{opcao}</option>
                    ))}
                  </select>
                )}
              />
              <p>Separe as UFs, os municípios e as linhas de crédito por vírgulas.</p>
              {(
                [
                  ['ufs', 'UFs', 'text'],
                  ['municipios', 'Municípios', 'text'],
                  ['linhasDeCredito', 'Linhas de crédito', 'text'],
                  ['areaMinimaHectares', 'Área mínima (ha)', 'number'],
                  ['areaMaximaHectares', 'Área máxima exclusiva (ha)', 'number'],
                ] as const
              ).map(([campo, rotulo, tipo]) => (
                <Campo
                  key={campo}
                  rotulo={rotulo}
                  erro={erroDoCampo(campo)}
                  controle={(p) => (
                    <input
                      {...p}
                      type={tipo}
                      min={tipo === 'number' ? 0 : undefined}
                      step={tipo === 'number' ? 'any' : undefined}
                      value={regra[campo]}
                      onChange={(e) => alterar({ [campo]: e.target.value })}
                    />
                  )}
                />
              ))}
              <button type="button" onClick={() => atualizar(regras.filter((_, j) => j !== i))}>
                Remover regra {i + 1}
              </button>
            </fieldset>
          );
        })}
        <button type="button" onClick={() => atualizar([...regras, rascunhoDeRegra()])}>
          Acrescentar regra
        </button>{' '}
        <button
          type="button"
          onClick={() =>
            void executar(async () => {
              setPrevia(
                await api.preverAplicabilidade({
                  regras: regras.map(converter),
                  ...(inicial ? { regrasAnteriores: inicial.regras } : {}),
                }),
              );
            })
          }
        >
          Prévia de aplicabilidade
        </button>
        {previa && (
          <div aria-live="polite">
            <p>
              Prévia nas fichas que você pode consultar. As regras não alteram os checklists já
              gravados.
            </p>
            {(
              [
                ['Passam a atender', previa.passamAAtender],
                ['Deixam de atender', previa.deixamDeAtender],
              ] as const
            ).map(([titulo, fichas]) => (
              <div key={titulo}>
                <strong>
                  {titulo} ({fichas.length})
                </strong>
                <ul>
                  {fichas.map((f) => (
                    <li key={f.id}>{f.nomeResponsavel}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </fieldset>
      <button disabled={ocupado}>Salvar requisito</button>{' '}
      <button type="button" disabled={ocupado} onClick={aoVoltar}>
        Cancelar
      </button>
    </form>
  );
}

function EditorDeModelo({
  api,
  requisitos,
  inicial,
  aoSalvar,
  aoVoltar,
  aoFalhar,
}: {
  api: ClienteApiCatalogo;
  requisitos: RequisitoDto[];
  inicial?: ModeloDeChecklistDto | undefined;
  aoSalvar: (m: ModeloDeChecklistDto) => void;
  aoVoltar: () => void;
  aoFalhar: Falha;
}) {
  const [ids, setIds] = useState(inicial?.requisitoIds ?? []);
  const [erros, setErros] = useState<Erros>({});
  const [ocupado, setOcupado] = useState(false);
  return (
    <form
      className="entrada"
      aria-label="Modelo de checklist"
      onSubmit={async (ev) => {
        ev.preventDefault();
        const dados = new FormData(ev.currentTarget);
        const linha = texto(dados, 'linhaDeCredito');
        const campos = {
          nome: texto(dados, 'nome'),
          descricao: texto(dados, 'descricao'),
          uf: texto(dados, 'uf').toUpperCase(),
          requisitoIds: ids,
        };
        setErros({});
        setOcupado(true);
        try {
          aoSalvar(
            inicial
              ? await api.salvarModelo(inicial.id, { ...campos, linhaDeCredito: linha || null })
              : await api.salvarModelo(undefined, {
                  ...campos,
                  ...(linha ? { linhaDeCredito: linha } : {}),
                }),
          );
        } catch (erro) {
          setErros(errosDoFormulario(erro, aoFalhar));
        } finally {
          setOcupado(false);
        }
      }}
    >
      <fieldset disabled={ocupado}>
        <legend>{inicial ? 'Editar modelo' : 'Novo modelo'}</legend>
        <Campo
          rotulo="Nome"
          erro={erros.nome}
          controle={(p) => <input {...p} name="nome" required defaultValue={inicial?.nome} />}
        />
        <Campo
          rotulo="Descrição"
          erro={erros.descricao}
          controle={(p) => <textarea {...p} name="descricao" defaultValue={inicial?.descricao} />}
        />
        <Campo
          rotulo="UF"
          erro={erros.uf}
          controle={(p) => (
            <input
              {...p}
              name="uf"
              minLength={2}
              maxLength={2}
              required
              defaultValue={inicial?.uf ?? 'MT'}
            />
          )}
        />
        <Campo
          rotulo="Linha de crédito"
          erro={erros.linhaDeCredito}
          controle={(p) => (
            <input {...p} name="linhaDeCredito" defaultValue={inicial?.linhaDeCredito ?? ''} />
          )}
        />
        <fieldset aria-invalid={Boolean(erros.requisitoIds)}>
          <legend>Requisitos na ordem de seleção</legend>
          {erros.requisitoIds && <p role="alert">{erros.requisitoIds}</p>}
          {requisitos
            .filter((r) => r.situacao === 'ativo' || ids.includes(r.id))
            .map((r) => (
              <label className="opcao" key={r.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(r.id)}
                  onChange={(e) =>
                    setIds(e.target.checked ? [...ids, r.id] : ids.filter((id) => id !== r.id))
                  }
                />
                {r.nome}
                {r.situacao === 'inativo' ? ' (inativo)' : ''}
                {ids.includes(r.id) ? (
                  <small aria-hidden="true"> · {ids.indexOf(r.id) + 1}º</small>
                ) : null}
              </label>
            ))}
        </fieldset>
      </fieldset>
      <button disabled={ocupado}>Salvar modelo</button>{' '}
      <button type="button" disabled={ocupado} onClick={aoVoltar}>
        Cancelar
      </button>
    </form>
  );
}

type Edicao =
  { tipo: 'requisito'; item?: RequisitoDto } | { tipo: 'modelo'; item?: ModeloDeChecklistDto };

export function CatalogoChecklist({ api, podeEditar, aoFalhar }: Props) {
  const [dados, setDados] = useState<{
    requisitos: RequisitoDto[];
    modelos: ModeloDeChecklistDto[];
  }>();
  const [edicao, setEdicao] = useState<Edicao>();
  const [meses, setMeses] = useState(6);
  const [alterando, setAlterando] = useState<string>();
  useEffect(() => {
    let ativo = true;
    Promise.all([api.listarRequisitos(), api.listarModelos()])
      .then(([requisitos, modelos]) => {
        if (ativo) setDados({ requisitos, modelos });
      })
      .catch((erro: unknown) => {
        if (ativo) aoFalhar(erro);
      });
    return () => {
      ativo = false;
    };
  }, [api, aoFalhar]);
  if (!dados) return <p role="status">Carregando catálogo…</p>;
  const limite = new Date();
  const dia = limite.getUTCDate();
  limite.setUTCDate(1);
  limite.setUTCMonth(limite.getUTCMonth() - meses);
  const ultimoDia = new Date(
    Date.UTC(limite.getUTCFullYear(), limite.getUTCMonth() + 1, 0),
  ).getUTCDate();
  limite.setUTCDate(Math.min(dia, ultimoDia));
  const salvarRequisito = (item: RequisitoDto) =>
    setDados({
      ...dados,
      requisitos: dados.requisitos.some((r) => r.id === item.id)
        ? dados.requisitos.map((r) => (r.id === item.id ? item : r))
        : [...dados.requisitos, item],
    });
  return (
    <section className="gestao-checklist">
      <h2>Catálogo de requisitos</h2>
      <label>
        Meses para alertar sobre revisão{' '}
        <input
          type="number"
          min={1}
          max={120}
          value={meses}
          onChange={(e) => {
            const n = e.currentTarget.valueAsNumber;
            if (Number.isInteger(n) && n > 0 && n <= 120) setMeses(n);
          }}
        />
      </label>
      {podeEditar && !edicao && (
        <p>
          <button type="button" onClick={() => setEdicao({ tipo: 'requisito' })}>
            Novo requisito
          </button>
        </p>
      )}
      {edicao?.tipo === 'requisito' && podeEditar && (
        <EditorDeRequisito
          api={api}
          inicial={edicao.item}
          aoFalhar={aoFalhar}
          aoSalvar={(r) => {
            salvarRequisito(r);
            setEdicao(undefined);
          }}
          aoVoltar={() => setEdicao(undefined)}
        />
      )}
      <table>
        <thead>
          <tr>
            <th>Requisito</th>
            <th>Revisado em</th>
            <th>Situação</th>
            {podeEditar && <th>Ações</th>}
          </tr>
        </thead>
        <tbody>
          {dados.requisitos.map((r) => (
            <tr key={r.id}>
              <td>{r.nome}</td>
              <td>
                {data.format(new Date(r.revisadoEm))}
                {r.situacao === 'ativo' && new Date(r.revisadoEm) < limite && (
                  <p>Revisão em atraso</p>
                )}
              </td>
              <td>{r.situacao === 'ativo' ? 'Ativo' : 'Inativo'}</td>
              {podeEditar && (
                <td>
                  <button
                    type="button"
                    disabled={Boolean(edicao || alterando)}
                    onClick={() => setEdicao({ tipo: 'requisito', item: r })}
                  >
                    Editar {r.nome}
                  </button>{' '}
                  <button
                    type="button"
                    disabled={Boolean(edicao || alterando)}
                    onClick={async () => {
                      setAlterando(r.id);
                      try {
                        salvarRequisito(
                          await api.situacaoDoRequisito(
                            r.id,
                            r.situacao === 'ativo' ? 'inativo' : 'ativo',
                          ),
                        );
                      } catch (erro) {
                        aoFalhar(erro);
                      } finally {
                        setAlterando(undefined);
                      }
                    }}
                  >
                    {r.situacao === 'ativo' ? 'Inativar' : 'Reativar'} {r.nome}
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Modelos de checklist</h2>
      {podeEditar && !edicao && (
        <button type="button" onClick={() => setEdicao({ tipo: 'modelo' })}>
          Novo modelo
        </button>
      )}
      {edicao?.tipo === 'modelo' && podeEditar && (
        <EditorDeModelo
          api={api}
          requisitos={dados.requisitos}
          inicial={edicao.item}
          aoFalhar={aoFalhar}
          aoVoltar={() => setEdicao(undefined)}
          aoSalvar={(m) => {
            setDados({
              ...dados,
              modelos: dados.modelos.some((x) => x.id === m.id)
                ? dados.modelos.map((x) => (x.id === m.id ? m : x))
                : [...dados.modelos, m],
            });
            setEdicao(undefined);
          }}
        />
      )}
      <ul>
        {dados.modelos.map((m) => (
          <li key={m.id}>
            {m.nome} · {m.uf} · {m.situacao} · {m.requisitoIds.length} requisitos{' '}
            {podeEditar && (
              <button
                type="button"
                disabled={Boolean(edicao || alterando)}
                onClick={() => setEdicao({ tipo: 'modelo', item: m })}
              >
                Editar {m.nome}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
