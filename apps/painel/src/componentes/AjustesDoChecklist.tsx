import { useEffect, useState } from 'react';
import type { FichaDetalheDto, ModeloDeChecklistDto, RequisitoDto } from '@produdoc/contratos';
import type { ClienteApiCatalogo } from '../servicos/cliente-api';
import {
  Campo,
  CamposDoRequisito,
  colherRequisito,
  errosDoFormulario,
  texto,
  type Erros,
} from './FormularioChecklist';

type Acao = 'acrescentar' | 'reaplicar' | { dispensar: string };
interface Props {
  ficha: FichaDetalheDto;
  api: ClienteApiCatalogo;
  acao: Acao;
  aoAlterar: (ficha: FichaDetalheDto) => void;
  aoCancelar: () => void;
  aoFalhar: (erro: unknown) => void;
}

export function AjustesDoChecklist({ ficha, api, acao, aoAlterar, aoCancelar, aoFalhar }: Props) {
  const [opcoes, setOpcoes] = useState<RequisitoDto[] | ModeloDeChecklistDto[]>();
  const [avulso, setAvulso] = useState(false);
  const [previa, setPrevia] = useState<{
    ficha: FichaDetalheDto;
    modeloId?: string;
    itens: string[];
  }>();
  const [erros, setErros] = useState<Erros>({});
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    let ativo = true;
    if (typeof acao === 'string') {
      (acao === 'reaplicar' ? api.listarModelos() : api.listarRequisitos())
        .then((resultado) => {
          if (ativo) setOpcoes(resultado);
        })
        .catch((erro: unknown) => {
          if (ativo) aoFalhar(erro);
        });
    }
    return () => {
      ativo = false;
    };
  }, [acao, api, aoFalhar]);
  const tentar = async (operacao: () => Promise<void>) => {
    setOcupado(true);
    setErros({});
    try {
      await operacao();
    } catch (erro) {
      setErros(errosDoFormulario(erro, aoFalhar));
    } finally {
      setOcupado(false);
    }
  };
  const titulo =
    acao === 'reaplicar'
      ? 'Reaplicar modelo'
      : acao === 'acrescentar'
        ? 'Acrescentar requisito'
        : 'Dispensar item';
  const existentes = new Set(ficha.checklist.itens.map(({ id }) => id));
  return (
    <form
      className="entrada ajuste-checklist"
      aria-label={titulo}
      onSubmit={(ev) => {
        ev.preventDefault();
        const dados = new FormData(ev.currentTarget);
        void tentar(async () => {
          if (typeof acao === 'object') {
            aoAlterar(await api.dispensar(ficha.id, acao.dispensar, texto(dados, 'motivo')));
          } else if (acao === 'acrescentar') {
            if (!avulso) {
              aoAlterar(
                await api.acrescentar(ficha.id, { requisitoId: texto(dados, 'requisitoIds') }),
              );
              return;
            }
            const { orgaoEmissor, validadeEmDias, linkDeReferencia, ...campos } =
              colherRequisito(dados);
            aoAlterar(
              await api.acrescentar(ficha.id, {
                ...campos,
                ...(orgaoEmissor ? { orgaoEmissor } : {}),
                ...(linkDeReferencia ? { linkDeReferencia } : {}),
                ...(validadeEmDias !== undefined ? { validadeEmDias } : {}),
              }),
            );
          } else if (previa) {
            const atual = previa;
            setPrevia(undefined);
            aoAlterar(
              await api.montar(ficha.id, {
                ...(atual.modeloId ? { modeloId: atual.modeloId } : {}),
                itensPrevistos: atual.itens,
                modeloPrevisto: atual.ficha.checklist.modeloId,
              }),
            );
          } else {
            const modeloId = texto(dados, 'modeloId');
            const entrada = modeloId ? { modeloId } : {};
            const proposta = await api.montar(ficha.id, { ...entrada, simular: true });
            const itens = proposta.checklist.itens
              .filter(({ id }) => !existentes.has(id))
              .sort((a, b) => {
                const evento = proposta.checklist.historico.at(-1);
                return evento?.tipo === 'modelo-aplicado'
                  ? evento.itens.indexOf(a.id) - evento.itens.indexOf(b.id)
                  : 0;
              })
              .map(({ id }) => id);
            setPrevia({ ficha: proposta, ...entrada, itens });
          }
        });
      }}
    >
      <fieldset disabled={ocupado}>
        <legend>{titulo}</legend>
        {typeof acao === 'object' ? (
          <>
            <p>{ficha.checklist.itens.find(({ id }) => id === acao.dispensar)?.nome}</p>
            <Campo
              rotulo="Motivo da dispensa"
              erro={erros.motivo}
              controle={(p) => <textarea {...p} name="motivo" required />}
            />
          </>
        ) : acao === 'acrescentar' ? (
          <>
            <label className="opcao">
              <input
                type="checkbox"
                checked={avulso}
                onChange={(e) => {
                  setAvulso(e.target.checked);
                  setErros({});
                }}
              />{' '}
              Criar requisito avulso nesta ficha
            </label>
            {avulso ? (
              <CamposDoRequisito erros={erros} avulso />
            ) : (
              <Campo
                rotulo="Requisito do catálogo"
                erro={erros.requisitoIds}
                controle={(p) => (
                  <select {...p} name="requisitoIds" required defaultValue="">
                    <option value="">
                      {opcoes ? 'Selecione um requisito' : 'Carregando requisitos…'}
                    </option>
                    {opcoes
                      ?.filter(({ id, situacao }) => situacao === 'ativo' && !existentes.has(id))
                      .map(({ id, nome }) => (
                        <option value={id} key={id}>
                          {nome}
                        </option>
                      ))}
                  </select>
                )}
              />
            )}
          </>
        ) : (
          <>
            <Campo
              rotulo="Modelo"
              erro={erros.modeloId}
              controle={(p) => (
                <select {...p} name="modeloId" disabled={Boolean(previa)} defaultValue="">
                  <option value="">Modelo pela UF e linha de crédito</option>
                  {opcoes
                    ?.filter(
                      (m): m is ModeloDeChecklistDto =>
                        'uf' in m && m.uf === ficha.uf && m.situacao === 'ativo',
                    )
                    .map(({ id, nome }) => (
                      <option value={id} key={id}>
                        {nome}
                      </option>
                    ))}
                </select>
              )}
            />
            {previa && (
              <div aria-live="polite">
                <p>
                  {previa.itens.length
                    ? 'Serão acrescentados ao checklist:'
                    : 'Nenhum requisito será acrescentado.'}
                </p>
                <ul>
                  {previa.ficha.checklist.itens
                    .filter(({ id }) => previa.itens.includes(id))
                    .map(({ id, nome }) => (
                      <li key={id}>{nome}</li>
                    ))}
                </ul>
                {previa.ficha.checklist.modeloId !== ficha.checklist.modeloId &&
                  previa.ficha.checklist.modeloId && (
                    <p>
                      Modelo vinculado após aplicar:{' '}
                      {opcoes?.find(({ id }) => id === previa.ficha.checklist.modeloId)?.nome ??
                        previa.ficha.checklist.modeloId}
                      .
                    </p>
                  )}
                <p>Os itens e as dispensas existentes serão preservados.</p>
              </div>
            )}
          </>
        )}
      </fieldset>
      <button type="submit" disabled={ocupado}>
        {acao === 'reaplicar' ? (previa ? 'Confirmar reaplicação' : 'Gerar prévia') : 'Salvar'}
      </button>{' '}
      <button type="button" disabled={ocupado} onClick={aoCancelar}>
        Cancelar
      </button>
    </form>
  );
}
