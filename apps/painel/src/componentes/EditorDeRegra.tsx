import {
  AtividadeProdutivaSchema,
  TipoDePosseSchema,
  type RegraDeAplicabilidadeDto,
} from '@produdoc/contratos';
import { Campo } from './FormularioChecklist';

export const UFS = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
] as const;

const ROTULOS_DE_POSSE: Record<string, string> = {
  propria: 'Própria',
  arrendada: 'Arrendada',
  parceria: 'Parceria',
  comodato: 'Comodato',
  posse: 'Posse',
  assentamento: 'Assentamento',
};

const ROTULOS_DE_ATIVIDADE: Record<string, string> = {
  'lavoura-temporaria': 'Lavoura temporária',
  'lavoura-permanente': 'Lavoura permanente',
  horticultura: 'Horticultura',
  fruticultura: 'Fruticultura',
  'pecuaria-de-leite': 'Pecuária de leite',
  'pecuaria-de-corte': 'Pecuária de corte',
  avicultura: 'Avicultura',
  suinocultura: 'Suinocultura',
  piscicultura: 'Piscicultura',
  apicultura: 'Apicultura',
  extrativismo: 'Extrativismo',
  agroindustria: 'Agroindústria',
  outra: 'Outra',
};

type TipoDePosse = NonNullable<RegraDeAplicabilidadeDto['tiposDePosse']>[number];
type Atividade = NonNullable<RegraDeAplicabilidadeDto['atividades']>[number];

/** Estado do formulário de uma regra: listas e textos, antes de virar o DTO. */
export interface RascunhoDeRegra {
  tiposDePosse: TipoDePosse[];
  atividades: Atividade[];
  ufs: string[];
  municipios: string;
  linhasDeCredito: string;
  areaMinimaHectares: string;
  areaMaximaHectares: string;
}

const lista = (valor: string) =>
  valor
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

export const rascunhoDeRegra = (regra: RegraDeAplicabilidadeDto = {}): RascunhoDeRegra => ({
  tiposDePosse: [...(regra.tiposDePosse ?? [])],
  atividades: [...(regra.atividades ?? [])],
  ufs: [...(regra.ufs ?? [])],
  municipios: regra.municipios?.join(', ') ?? '',
  linhasDeCredito: regra.linhasDeCredito?.join(', ') ?? '',
  areaMinimaHectares: String(regra.areaMinimaHectares ?? ''),
  areaMaximaHectares: String(regra.areaMaximaHectares ?? ''),
});

/** Critério sem valor fica de fora: significa "qualquer". */
export const converterRegra = (r: RascunhoDeRegra): RegraDeAplicabilidadeDto => ({
  ...(r.tiposDePosse.length ? { tiposDePosse: r.tiposDePosse } : {}),
  ...(r.atividades.length ? { atividades: r.atividades } : {}),
  ...(r.ufs.length ? { ufs: r.ufs } : {}),
  ...(lista(r.municipios).length ? { municipios: lista(r.municipios) } : {}),
  ...(lista(r.linhasDeCredito).length ? { linhasDeCredito: lista(r.linhasDeCredito) } : {}),
  ...(r.areaMinimaHectares ? { areaMinimaHectares: Number(r.areaMinimaHectares) } : {}),
  ...(r.areaMaximaHectares ? { areaMaximaHectares: Number(r.areaMaximaHectares) } : {}),
});

const ha = (n: number) => `${n.toLocaleString('pt-BR')} ha`;

/** A faixa vale de `mínima` (inclusive) até `máxima` (exclusive). */
export function legendaDaFaixa(minima?: number, maxima?: number): string {
  if (minima !== undefined && maxima !== undefined) {
    return `Atende fichas de ${ha(minima)} até menos de ${ha(maxima)}.`;
  }
  if (minima !== undefined) return `Atende fichas com ${ha(minima)} ou mais.`;
  if (maxima !== undefined) return `Atende fichas com menos de ${ha(maxima)}.`;
  return 'Qualquer área.';
}

const ou = (itens: readonly string[]) => itens.join(' ou ');

/** Descreve a regra em uma frase, para conferir de relance o que ela exige. */
export function resumoDaRegra(regra: RegraDeAplicabilidadeDto): string {
  const partes: string[] = [];
  if (regra.tiposDePosse) {
    partes.push(
      `posse ${ou(regra.tiposDePosse.map((t) => (ROTULOS_DE_POSSE[t] ?? t).toLowerCase()))}`,
    );
  }
  if (regra.atividades) {
    partes.push(
      `com ${ou(regra.atividades.map((a) => (ROTULOS_DE_ATIVIDADE[a] ?? a).toLowerCase()))}`,
    );
  }
  if (regra.ufs) partes.push(`em ${ou(regra.ufs)}`);
  if (regra.municipios) partes.push(`no município de ${ou(regra.municipios)}`);
  if (regra.areaMinimaHectares !== undefined || regra.areaMaximaHectares !== undefined) {
    const faixa = legendaDaFaixa(regra.areaMinimaHectares, regra.areaMaximaHectares);
    partes.push(faixa.replace(/^Atende fichas /, '').replace(/\.$/, ''));
  }
  if (regra.linhasDeCredito) partes.push(`na linha ${ou(regra.linhasDeCredito)}`);
  return partes.length
    ? `Vale para fichas: ${partes.join('; ')}.`
    : 'Nenhum critério preenchido: a regra será recusada ao salvar.';
}

function Marcacoes<T extends string>({
  legenda,
  opcoes,
  rotulo,
  marcados,
  erro,
  aoAlterar,
}: {
  legenda: string;
  opcoes: readonly T[];
  rotulo: (valor: T) => string;
  marcados: readonly T[];
  erro?: string | undefined;
  aoAlterar: (proximos: T[]) => void;
}) {
  return (
    <fieldset aria-invalid={Boolean(erro)}>
      <legend>
        {legenda}{' '}
        <small>{marcados.length ? `(${marcados.length} de ${opcoes.length})` : '(qualquer)'}</small>
      </legend>
      {opcoes.map((opcao) => (
        <label key={opcao} style={{ display: 'inline-block', marginRight: '1rem' }}>
          <input
            type="checkbox"
            checked={marcados.includes(opcao)}
            onChange={(e) =>
              aoAlterar(
                e.currentTarget.checked
                  ? [...marcados, opcao]
                  : marcados.filter((m) => m !== opcao),
              )
            }
          />{' '}
          {rotulo(opcao)}
        </label>
      ))}
      {erro && <span role="alert">{erro}</span>}
    </fieldset>
  );
}

interface Props {
  indice: number;
  regra: RascunhoDeRegra;
  erros: Record<string, string | undefined>;
  aoAlterar: (mudanca: Partial<RascunhoDeRegra>) => void;
  aoRemover: () => void;
}

/** Uma regra de aplicabilidade: todos os critérios marcados precisam valer (E). */
export function EditorDeRegra({ indice, regra, erros, aoAlterar, aoRemover }: Props) {
  const erro = (campo: keyof RascunhoDeRegra) => erros[`regras.${indice}.${campo}`];
  const dto = converterRegra(regra);
  return (
    <fieldset>
      <legend>Regra {indice + 1}</legend>
      <p>Critério sem marcação vale para qualquer ficha.</p>
      <Marcacoes
        legenda="Tipos de posse"
        opcoes={TipoDePosseSchema.options}
        rotulo={(v) => ROTULOS_DE_POSSE[v] ?? v}
        marcados={regra.tiposDePosse}
        erro={erro('tiposDePosse')}
        aoAlterar={(tiposDePosse) => aoAlterar({ tiposDePosse })}
      />
      <Marcacoes
        legenda="Atividades"
        opcoes={AtividadeProdutivaSchema.options}
        rotulo={(v) => ROTULOS_DE_ATIVIDADE[v] ?? v}
        marcados={regra.atividades}
        erro={erro('atividades')}
        aoAlterar={(atividades) => aoAlterar({ atividades })}
      />
      <Marcacoes
        legenda="UFs"
        opcoes={UFS}
        rotulo={(v) => v}
        marcados={regra.ufs}
        erro={erro('ufs')}
        aoAlterar={(ufs) => aoAlterar({ ufs })}
      />
      <Campo
        rotulo="Municípios"
        erro={erro('municipios')}
        controle={(p) => (
          <input
            {...p}
            type="text"
            placeholder="Ex.: Cuiabá, Várzea Grande"
            value={regra.municipios}
            onChange={(e) => aoAlterar({ municipios: e.target.value })}
          />
        )}
      />
      <Campo
        rotulo="Linhas de crédito"
        erro={erro('linhasDeCredito')}
        controle={(p) => (
          <input
            {...p}
            type="text"
            placeholder="Ex.: pronaf-custeio, pronaf-investimento"
            value={regra.linhasDeCredito}
            onChange={(e) => aoAlterar({ linhasDeCredito: e.target.value })}
          />
        )}
      />
      <p>Separe vários municípios ou linhas de crédito por vírgula. Vazio vale para qualquer um.</p>
      {(
        [
          ['areaMinimaHectares', 'A partir de (ha, inclusive)'],
          ['areaMaximaHectares', 'Até (ha, não inclusive)'],
        ] as const
      ).map(([campo, rotulo]) => (
        <Campo
          key={campo}
          rotulo={rotulo}
          erro={erro(campo)}
          controle={(p) => (
            <input
              {...p}
              type="number"
              min={0}
              step="any"
              value={regra[campo]}
              onChange={(e) => aoAlterar({ [campo]: e.target.value })}
            />
          )}
        />
      ))}
      <p>{legendaDaFaixa(dto.areaMinimaHectares, dto.areaMaximaHectares)}</p>
      <p aria-live="polite">
        <strong>{resumoDaRegra(dto)}</strong>
      </p>
      <button type="button" onClick={aoRemover}>
        Remover regra {indice + 1}
      </button>
    </fieldset>
  );
}
