import { SituacaoDePendenciaSchema, type RequisitoDto } from '@produdoc/contratos';
import { useEffect, useState } from 'react';
import type { ClienteApiCatalogo, FiltroDaFila } from '../servicos/cliente-api';
import { ROTULO_SITUACAO } from './rotulos';

interface Props {
  api: ClienteApiCatalogo;
  filtro: FiltroDaFila;
  aoMudar: (filtro: FiltroDaFila) => void;
  aoFalhar: (erro: unknown) => void;
}

/** Filtra a fila por pendência: qual documento falta resolver e em que situação ele está. */
export function FiltroDePendencias({ api, filtro, aoMudar, aoFalhar }: Props) {
  const [requisitos, setRequisitos] = useState<RequisitoDto[]>([]);

  useEffect(() => {
    let naTela = true;
    api
      .listarRequisitos()
      .then((lista) => naTela && setRequisitos(lista))
      .catch((erro: unknown) => naTela && aoFalhar(erro));
    return () => {
      naTela = false;
    };
  }, [api, aoFalhar]);

  const montar = (pendencia: string, situacao: string): FiltroDaFila => ({
    ...(pendencia ? { pendencia } : {}),
    ...(situacao ? { situacaoDaPendencia: SituacaoDePendenciaSchema.parse(situacao) } : {}),
  });
  const documento = filtro.pendencia ?? '';
  const situacao = filtro.situacaoDaPendencia ?? '';

  return (
    <fieldset className="filtro-da-fila">
      <legend>Pendências</legend>
      <label>
        Filtrar por documento
        <select value={documento} onChange={(e) => aoMudar(montar(e.target.value, situacao))}>
          <option value="">Qualquer documento</option>
          {requisitos.map((r) => (
            <option key={r.id} value={r.id}>
              {r.situacao === 'inativo' ? `${r.nome} (inativa)` : r.nome}
            </option>
          ))}
        </select>
      </label>
      <label>
        Filtrar por situação
        <select value={situacao} onChange={(e) => aoMudar(montar(documento, e.target.value))}>
          <option value="">Qualquer situação</option>
          {SituacaoDePendenciaSchema.options.map((s) => (
            <option key={s} value={s}>
              {ROTULO_SITUACAO[s]}
            </option>
          ))}
        </select>
      </label>
      {(documento || situacao) && (
        <button type="button" onClick={() => aoMudar({})}>
          Limpar filtro
        </button>
      )}
    </fieldset>
  );
}
