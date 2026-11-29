import {
  AtividadeProdutivaSchema,
  ParentescoSchema,
  TipoDePosseSchema,
  VALOR_DE_ENTRADA_POR_CAMPO,
  type DadosCadastraisDto,
  type NomeDoCampoDto,
  type ValorCadastralDto,
  type MembroEntradaDto,
} from '@produdoc/contratos';
import { Home } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ROTULO_CAMPO } from './rotulos';

type MembroEditavel = MembroEntradaDto & { preservarCpfDaPosicao?: number };
type Campo = NonNullable<DadosCadastraisDto[NomeDoCampoDto]>;

interface Props {
  dados: DadosCadastraisDto;
  /** Perguntados pelo WhatsApp e não respondidos (#12). */
  semResposta?: readonly NomeDoCampoDto[] | undefined;
  salvar: (campo: NomeDoCampoDto, valor: ValorCadastralDto, versao?: string) => Promise<boolean>;
  confirmar: (campo: NomeDoCampoDto) => Promise<boolean>;
  marcar: (campo: NomeDoCampoDto) => Promise<boolean>;
  ouvir: (campo: NomeDoCampoDto) => Promise<Blob | undefined>;
}

const rotulo = (valor: string) => valor.replaceAll('-', ' ');
const ORIGEM = { audio: 'Áudio', texto: 'Texto', foto: 'Foto', intermediario: 'Intermediário' };
const CONFIRMACAO = {
  rascunho: 'Rascunho',
  'confirmado-pelo-agricultor': 'Confirmado pelo agricultor',
  'confirmado-pelo-intermediario': 'Confirmado pelo intermediário',
};

function valorExibido(nome: NomeDoCampoDto, valor: Campo['valor']) {
  if (!Array.isArray(valor))
    return typeof valor === 'number'
      ? valor.toLocaleString('pt-BR')
      : nome === 'tipoDePosse'
        ? rotulo(valor)
        : valor;
  if (!valor.length) return 'Nenhum';
  return (
    <ul>
      {valor.map((v, i) => (
        <li key={i}>
          {typeof v === 'string'
            ? rotulo(v)
            : [
                v.nome,
                rotulo(v.parentesco),
                v.idade === undefined ? null : `${v.idade} anos`,
                v.dataNascimento,
                v.cpfMascarado,
              ]
                .filter(Boolean)
                .join(' · ')}
        </li>
      ))}
    </ul>
  );
}

function Player({ ouvir }: { ouvir: () => Promise<Blob | undefined> }) {
  const [blob, setBlob] = useState<Blob>();
  const [url, setUrl] = useState<string>();
  const [estado, setEstado] = useState<'pronto' | 'carregando' | 'indisponivel'>('pronto');
  useEffect(() => {
    if (!blob) return;
    const criada = URL.createObjectURL(blob);
    setUrl(criada);
    return () => URL.revokeObjectURL(criada);
  }, [blob]);
  if (url) return <audio controls src={url} aria-label="Áudio original" />;
  if (estado === 'indisponivel') return <p role="status">Áudio original indisponível.</p>;
  return (
    <button
      type="button"
      disabled={estado === 'carregando'}
      onClick={async () => {
        setEstado('carregando');
        const audio = await ouvir();
        if (audio) setBlob(audio);
        else setEstado('indisponivel');
      }}
    >
      Ouvir áudio original
    </button>
  );
}

function Editor({
  nome,
  campo,
  salvar,
  cancelar,
}: {
  nome: NomeDoCampoDto;
  campo: Campo | undefined;
  salvar: Props['salvar'];
  cancelar: () => void;
}) {
  const atual = campo?.valor;
  const [texto, setTexto] = useState(
    typeof atual === 'string' || typeof atual === 'number' ? String(atual) : '',
  );
  const [atividades, setAtividades] = useState<string[]>(
    nome === 'atividades' && Array.isArray(atual)
      ? atual.flatMap((v) => (typeof v === 'string' ? [v] : []))
      : [],
  );
  const [membros, setMembros] = useState<MembroEditavel[]>(
    nome === 'membros' && Array.isArray(atual)
      ? atual.flatMap((v, i) =>
          typeof v === 'string'
            ? []
            : [
                {
                  nome: v.nome,
                  parentesco: v.parentesco,
                  ...(v.idade !== undefined ? { idade: v.idade } : {}),
                  ...(v.dataNascimento ? { dataNascimento: v.dataNascimento } : {}),
                  ...(v.cpfMascarado ? { preservarCpfDaPosicao: i } : {}),
                },
              ],
        )
      : [],
  );
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const escalarNumerico = nome === 'areaHectares' || nome === 'rendaAnualEstimada';
  return (
    <form
      onSubmit={async (ev) => {
        ev.preventDefault();
        const valor =
          nome === 'membros'
            ? membros
            : nome === 'atividades'
              ? atividades
              : escalarNumerico
                ? texto.trim()
                  ? Number(texto)
                  : undefined
                : texto;
        const resultado = VALOR_DE_ENTRADA_POR_CAMPO[nome].safeParse(valor);
        if (!resultado.success) {
          setErro('Confira o valor informado.');
          return;
        }
        setErro('');
        setEnviando(true);
        if (
          await salvar(nome, resultado.data, nome === 'membros' ? campo?.registradoEm : undefined)
        )
          cancelar();
        else setEnviando(false);
      }}
    >
      {nome === 'membros' ? (
        <>
          {membros.map((m, i) => {
            const mudar = (valor: Partial<MembroEditavel>) =>
              setMembros((lista) =>
                lista.map((item, j) => (j === i ? { ...item, ...valor } : item)),
              );
            return (
              <fieldset key={i}>
                <legend>Membro {i + 1}</legend>
                <label>
                  Nome{' '}
                  <input
                    required
                    value={m.nome}
                    onChange={(e) => mudar({ nome: e.target.value })}
                  />
                </label>
                <label>
                  Parentesco{' '}
                  <select
                    value={m.parentesco}
                    onChange={(e) => mudar({ parentesco: ParentescoSchema.parse(e.target.value) })}
                  >
                    {ParentescoSchema.options.map((opcao) => (
                      <option key={opcao} value={opcao}>
                        {rotulo(opcao)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Idade{' '}
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={m.idade ?? ''}
                    onChange={(e) => {
                      const idade = e.target.value;
                      if (idade) mudar({ idade: Number(idade) });
                      else
                        setMembros((lista) =>
                          lista.map((item, j) =>
                            j === i
                              ? (Object.fromEntries(
                                  Object.entries(item).filter(([chave]) => chave !== 'idade'),
                                ) as MembroEditavel)
                              : item,
                          ),
                        );
                    }}
                  />
                </label>
                <label>
                  Data de nascimento{' '}
                  <input
                    type="date"
                    value={m.dataNascimento ?? ''}
                    onChange={(e) => {
                      const dataNascimento = e.target.value;
                      if (dataNascimento) mudar({ dataNascimento });
                      else
                        setMembros((lista) =>
                          lista.map((item, j) =>
                            j === i
                              ? (Object.fromEntries(
                                  Object.entries(item).filter(
                                    ([chave]) => chave !== 'dataNascimento',
                                  ),
                                ) as MembroEditavel)
                              : item,
                          ),
                        );
                    }}
                  />
                </label>
                <button type="button" onClick={() => setMembros(membros.filter((_, j) => j !== i))}>
                  Remover membro
                </button>
              </fieldset>
            );
          })}
          <button
            type="button"
            onClick={() => setMembros([...membros, { nome: '', parentesco: 'outro' }])}
          >
            Acrescentar membro
          </button>
        </>
      ) : nome === 'atividades' ? (
        <fieldset>
          <legend>Atividades</legend>
          {AtividadeProdutivaSchema.options.map((atividade) => (
            <label key={atividade}>
              <input
                type="checkbox"
                checked={atividades.includes(atividade)}
                onChange={(e) =>
                  setAtividades(
                    e.target.checked
                      ? [...atividades, atividade]
                      : atividades.filter((a) => a !== atividade),
                  )
                }
              />
              {rotulo(atividade)}
            </label>
          ))}
        </fieldset>
      ) : nome === 'tipoDePosse' ? (
        <label>
          Tipo de posse{' '}
          <select value={texto} onChange={(e) => setTexto(e.target.value)} required>
            <option value="">Selecione</option>
            {TipoDePosseSchema.options.map((opcao) => (
              <option key={opcao} value={opcao}>
                {rotulo(opcao)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label>
          {ROTULO_CAMPO[nome]}{' '}
          <input
            required
            type={escalarNumerico ? 'number' : 'text'}
            step={escalarNumerico ? 'any' : undefined}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
        </label>
      )}
      {erro && <p role="alert">{erro}</p>}
      <button type="submit" disabled={enviando}>
        Salvar dado
      </button>
      <button type="button" disabled={enviando} onClick={cancelar}>
        Cancelar
      </button>
    </form>
  );
}

export function DadosDaFamilia({
  dados,
  semResposta = [],
  salvar,
  confirmar,
  marcar,
  ouvir,
}: Props) {
  const [editando, setEditando] = useState<NomeDoCampoDto>();
  const [aguardando, setAguardando] = useState(false);
  const executar = async (acao: () => Promise<boolean>) => {
    setAguardando(true);
    try {
      await acao();
    } finally {
      setAguardando(false);
    }
  };
  return (
    <section
      aria-labelledby="dados-cadastrais"
      className="rounded-xl border border-pd-border bg-white p-5 shadow-pd"
    >
      <h3 id="dados-cadastrais" className="mt-0 flex items-center gap-2">
        <Home className="size-5" aria-hidden />
        Dados da família e da propriedade
      </h3>
      <div className="grid gap-3 lg:grid-cols-2">
        {(Object.entries(ROTULO_CAMPO) as [NomeDoCampoDto, string][]).map(([nome, titulo]) => {
          const campo = dados[nome];
          const evidencia = campo?.evidenciaDeAudio;
          return (
            <article key={nome} className="campo-cadastral">
              <h4>{titulo}</h4>
              {campo ? (
                <>
                  <div>{valorExibido(nome, campo.valor)}</div>
                  <p>
                    <span className="selo-cadastral">{ORIGEM[campo.origem]}</span>{' '}
                    <span className="selo-cadastral">{CONFIRMACAO[campo.confirmacao]}</span>
                  </p>
                  {campo.perguntarNovamente && (
                    <p>
                      <span className="selo selo-pendente">Marcado para perguntar novamente</span>
                    </p>
                  )}
                  {campo.precisaRevisao && (
                    <p>
                      <span className="selo selo-pendente">Requer conferência</span>
                    </p>
                  )}
                  {evidencia && <blockquote>{evidencia.transcricao}</blockquote>}
                  {evidencia?.audioDisponivel && (
                    <Player key={campo.registradoEm} ouvir={() => ouvir(nome)} />
                  )}
                  {campo.historico.length > 0 && (
                    <details>
                      <summary>Histórico de correções</summary>
                      <ul>
                        {campo.historico.map((h, i) => (
                          <li key={i}>
                            {ORIGEM[h.origem]} · {CONFIRMACAO[h.confirmacao]}
                            {valorExibido(nome, h.valor)}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </>
              ) : (
                <p>
                  {semResposta.includes(nome)
                    ? 'Não informado: perguntado pelo WhatsApp, sem resposta'
                    : 'Não informado'}
                </p>
              )}
              {editando === nome ? (
                <Editor
                  nome={nome}
                  campo={campo}
                  salvar={salvar}
                  cancelar={() => setEditando(undefined)}
                />
              ) : (
                <>
                  <button
                    type="button"
                    disabled={aguardando || !!editando}
                    onClick={() => setEditando(nome)}
                  >
                    {campo ? 'Corrigir' : 'Informar'}
                  </button>{' '}
                  {campo &&
                    (campo.confirmacao !== 'confirmado-pelo-intermediario' ||
                      campo.perguntarNovamente) && (
                      <button
                        type="button"
                        disabled={aguardando || !!editando}
                        onClick={() => void executar(() => confirmar(nome))}
                      >
                        Confirmar
                      </button>
                    )}{' '}
                  {campo && !campo.perguntarNovamente && (
                    <button
                      type="button"
                      disabled={aguardando || !!editando}
                      onClick={() => void executar(() => marcar(nome))}
                    >
                      Perguntar novamente
                    </button>
                  )}
                </>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
