import { useId, type ReactNode } from 'react';
import { ErroDaApi } from '../servicos/cliente-api';
import type { RequisitoDto } from '@produdoc/contratos';

export type Erros = Partial<Record<string, string>>;

const CAMPOS_POR_CODIGO: Record<string, string> = {
  NOME_INVALIDO: 'nome',
  NOME_SIMPLES_INVALIDO: 'nomeSimples',
  ORGAO_EMISSOR_VAZIO: 'orgaoEmissor',
  MODELO_INATIVO: 'modeloId',
  MODELO_NAO_ENCONTRADO: 'modeloId',
  ITEM_JA_NO_CHECKLIST: 'requisitoIds',
  LINK_DE_REFERENCIA_OBRIGATORIO: 'linkDeReferencia',
  LINK_DE_REFERENCIA_INVALIDO: 'linkDeReferencia',
  CAMADA_INVALIDA: 'camada',
  VALIDADE_INVALIDA: 'validadeEmDias',
  REGRA_INVALIDA: 'regras',
  FAIXA_DE_AREA_INVALIDA: 'regras',
  UF_INVALIDA: 'uf',
  LINHA_DE_CREDITO_INVALIDA: 'linhaDeCredito',
  MODELO_SEM_REQUISITOS: 'requisitoIds',
  REQUISITO_REPETIDO: 'requisitoIds',
  REQUISITO_NAO_ENCONTRADO: 'requisitoIds',
  REQUISITO_INATIVO: 'requisitoIds',
  MOTIVO_OBRIGATORIO: 'motivo',
  // Ações de regularização (#57).
  ITEM_SEM_PENDENCIA: 'itemId',
  DESCRICAO_OBRIGATORIA: 'descricao',
  PROXIMO_PASSO_OBRIGATORIO: 'proximoPasso',
  INTERMEDIARIO_INVALIDO: 'responsavelId',
  DEPENDENCIA_INCOMPATIVEL: 'dependeDe',
  JUSTIFICATIVA_OBRIGATORIA: 'justificativa',
  // Impedimentos (#76).
  ORIGEM_INCOMPATIVEL: 'origem',
};

export function errosDoFormulario(erro: unknown, aoFalhar: (erro: unknown) => void): Erros {
  if (erro instanceof ErroDaApi) {
    if (erro.campos.length && erro.campos.every(({ campo }) => campo)) {
      return Object.fromEntries(
        erro.campos.map(({ campo, motivo }) => {
          const segmentos = campo.split('.');
          return [
            segmentos[0] === 'regras' && segmentos.length >= 3
              ? segmentos.slice(0, 3).join('.')
              : segmentos[0]!,
            motivo,
          ];
        }),
      );
    }
    const campo = CAMPOS_POR_CODIGO[erro.codigo];
    if (campo) return { [campo]: erro.message };
  }
  aoFalhar(erro);
  return {};
}

export const texto = (dados: FormData, campo: string) => String(dados.get(campo) ?? '').trim();

export function colherRequisito(dados: FormData) {
  const validade = texto(dados, 'validadeEmDias');
  return {
    nome: texto(dados, 'nome'),
    nomeSimples: texto(dados, 'nomeSimples'),
    descricao: texto(dados, 'descricao'),
    camada: Number(dados.get('camada')),
    orgaoEmissor: texto(dados, 'orgaoEmissor'),
    linkDeReferencia: texto(dados, 'linkDeReferencia'),
    validadeEmDias: validade ? Number(validade) : undefined,
  };
}

export function Campo({
  rotulo,
  erro,
  controle,
}: {
  rotulo: string;
  erro?: string | undefined;
  controle: (props: {
    id: string;
    'aria-invalid': boolean;
    'aria-describedby'?: string;
  }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      {controle({
        id,
        'aria-invalid': Boolean(erro),
        ...(erro ? { 'aria-describedby': id + '-erro' } : {}),
      })}
      {erro && (
        <span id={id + '-erro'} role="alert">
          {erro}
        </span>
      )}
    </div>
  );
}

export function CamposDoRequisito({
  requisito,
  erros,
  avulso = false,
}: {
  requisito?: RequisitoDto | undefined;
  erros: Erros;
  avulso?: boolean;
}) {
  return (
    <>
      <Campo
        rotulo="Nome"
        erro={erros.nome}
        controle={(props) => (
          <input {...props} name="nome" defaultValue={requisito?.nome} required />
        )}
      />
      <Campo
        rotulo="Nome para o agricultor"
        erro={erros.nomeSimples}
        controle={(props) => (
          <input {...props} name="nomeSimples" defaultValue={requisito?.nomeSimples} required />
        )}
      />
      <Campo
        rotulo="Descrição"
        erro={erros.descricao}
        controle={(props) => (
          <textarea {...props} name="descricao" defaultValue={requisito?.descricao} />
        )}
      />
      <Campo
        rotulo="Camada"
        erro={erros.camada}
        controle={(props) => (
          <select {...props} name="camada" defaultValue={requisito?.camada ?? 1}>
            <option value={1}>1 — Pessoais</option>
            <option value={2}>2 — Enquadramento</option>
            <option value={3}>3 — Terra</option>
            <option value={4}>4 — Ambiental</option>
          </select>
        )}
      />
      <Campo
        rotulo="Órgão emissor"
        erro={erros.orgaoEmissor}
        controle={(props) => (
          <input {...props} name="orgaoEmissor" defaultValue={requisito?.orgaoEmissor ?? ''} />
        )}
      />
      <Campo
        rotulo="Link de referência"
        erro={erros.linkDeReferencia}
        controle={(props) => (
          <input
            {...props}
            name="linkDeReferencia"
            type="url"
            defaultValue={requisito?.linkDeReferencia}
            required={!avulso}
          />
        )}
      />
      <Campo
        rotulo="Validade em dias"
        erro={erros.validadeEmDias}
        controle={(props) => (
          <input
            {...props}
            name="validadeEmDias"
            type="number"
            min={1}
            defaultValue={requisito?.validadeEmDias ?? ''}
          />
        )}
      />
    </>
  );
}
