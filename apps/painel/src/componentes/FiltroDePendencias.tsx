import { SituacaoDePendenciaSchema, type RequisitoDto } from '@produdoc/contratos';
import { useEffect, useRef } from 'react';
import type { ClienteApiCatalogo, FiltroDaFila } from '../servicos/cliente-api';
import { ROTULO_SITUACAO } from './rotulos';

interface Props {
  api: ClienteApiCatalogo;
  filtro: FiltroDaFila;
  /** Catálogo já carregado; fica com quem chama para sobreviver à ida a uma ficha e à volta. */
  requisitos: RequisitoDto[];
  aoCarregar: (requisitos: RequisitoDto[]) => void;
  aoMudar: (filtro: FiltroDaFila) => void;
  aoFalhar: (erro: unknown) => void;
}

/** Filtra a fila por pendência: qual documento falta resolver e em que situação ele está. */
export function FiltroDePendencias({
  api,
  filtro,
  requisitos,
  aoCarregar,
  aoMudar,
  aoFalhar,
}: Props) {
  const seletorDeDocumento = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    let naTela = true;
    api
      .listarRequisitos()
      .then((lista) => naTela && aoCarregar(lista))
      .catch((erro: unknown) => naTela && aoFalhar(erro));
    return () => {
      naTela = false;
    };
  }, [api, aoCarregar, aoFalhar]);

  const montar = (pendencia: string, situacao: string): FiltroDaFila => ({
    ...(pendencia ? { pendencia } : {}),
    ...(situacao ? { situacaoDaPendencia: SituacaoDePendenciaSchema.parse(situacao) } : {}),
  });
  const documento = filtro.pendencia ?? '';
  const situacao = filtro.situacaoDaPendencia ?? '';
  // Sem a opção na lista, o navegador mostraria "Qualquer documento" com a fila ainda filtrada.
  const foraDaLista = documento !== '' && !requisitos.some((r) => r.id === documento);

  return (
    <fieldset className="filtro-da-fila">
      <legend>Pendências</legend>
      <label>
        Filtrar por documento
        <select
          ref={seletorDeDocumento}
          value={documento}
          onChange={(e) => aoMudar(montar(e.target.value, situacao))}
        >
          <option value="">Qualquer documento</option>
          {foraDaLista && <option value={documento}>Documento selecionado</option>}
          {requisitos.map((r) => (
            <option key={r.id} value={r.id}>
              {r.situacao === 'inativo' ? `${r.nome} (inativo)` : r.nome}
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
        <button
          type="button"
          onClick={() => {
            // O botão sai da tela: o foco do teclado vai para o seletor, não para o topo da página.
            seletorDeDocumento.current?.focus();
            aoMudar({});
          }}
        >
          Limpar filtro
        </button>
      )}
    </fieldset>
  );
}
