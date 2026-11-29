import {
  DependenciaDaAcaoSchema,
  type EventoDaFichaDto,
  type FichaDetalheDto,
} from '@produdoc/contratos';
import {
  dataCurta,
  ROTULO_CAMPO,
  ROTULO_CAMPO_DA_ACAO,
  ROTULO_DEPENDENCIA,
  ROTULO_DOCUMENTO,
  ROTULO_CAMPO_DO_IMPEDIMENTO,
  ROTULO_ESTADO_DA_ACAO,
  ROTULO_ESTADO_DO_IMPEDIMENTO,
  ROTULO_ETAPA,
  ROTULO_ORIGEM_DO_IMPEDIMENTO,
  ROTULO_TIPO_DE_IMPEDIMENTO,
  ROTULO_SITUACAO,
} from './rotulos';

/** Nomes para descrever os eventos das ações: o item do checklist e a descrição atual da ação. */
type Contexto = Partial<Pick<FichaDetalheDto, 'acoes'>> & {
  itens?: FichaDetalheDto['checklist']['itens'];
  /** Nome de uma pessoa a partir do id; sem a função, o id aparece como está. */
  nomeDaPessoa?: (id: string) => string;
};

interface Props extends Contexto {
  eventos: EventoDaFichaDto[];
  /** Quem está logado: o autor aparece como "Você". */
  usuarioId: string;
}

type EventoDaAcao = Extract<EventoDaFichaDto, { acaoId: string }>;
type Alteracao = Extract<EventoDaFichaDto, { tipo: 'acao-alterada' }>['alteracoes'][number];

function valorDaAlteracao(
  campo: Alteracao['campo'],
  valor: string | null,
  nomeDaPessoa?: (id: string) => string,
) {
  if (valor === null) return '—';
  if (campo === 'responsavelId') return nomeDaPessoa?.(valor) ?? valor;
  if (campo === 'acompanharEm' || campo === 'dataDoProtocolo') return dataCurta(valor);
  if (campo === 'dependeDe') {
    const dependencia = DependenciaDaAcaoSchema.safeParse(valor);
    return dependencia.success ? ROTULO_DEPENDENCIA[dependencia.data] : valor;
  }
  return valor;
}

function descreverAcao(evento: EventoDaAcao, { itens, acoes, nomeDaPessoa }: Contexto): string {
  const item = itens?.find((i) => i.id === evento.itemId)?.nome ?? evento.itemId;
  if (evento.tipo === 'acao-criada') return `Ação criada (${item}): ${evento.descricao}`;
  const descricao = acoes?.find((a) => a.id === evento.acaoId)?.descricao;
  const acao = `Ação${descricao ? ` “${descricao}”` : ''} (${item})`;
  if (evento.tipo === 'acao-alterada') {
    const mudancas = evento.alteracoes.map(
      ({ campo, de, para }) =>
        `${ROTULO_CAMPO_DA_ACAO[campo]}: ${valorDaAlteracao(campo, de, nomeDaPessoa)} → ${valorDaAlteracao(campo, para, nomeDaPessoa)}`,
    );
    return `${acao} alterada. ${mudancas.join('; ')}`;
  }
  const { de, para, justificativa } = evento;
  if (para === 'concluida') return `${acao} concluída: ${justificativa ?? ''}`;
  const passagem = `${ROTULO_ESTADO_DA_ACAO[de]} → ${ROTULO_ESTADO_DA_ACAO[para]}`;
  const observacao = justificativa ? ` (${justificativa})` : '';
  return de === 'concluida'
    ? `${acao} reaberta: ${passagem}${observacao}`
    : `${acao}: ${passagem}${observacao}`;
}

type EventoDoImpedimento = Extract<EventoDaFichaDto, { impedimentoId: string }>;

/** Impedimentos (#76): o histórico mostra o tipo, a origem da informação e cada mudança. */
function descreverImpedimento(evento: EventoDoImpedimento, { nomeDaPessoa }: Contexto): string {
  const tipo = ROTULO_TIPO_DE_IMPEDIMENTO[evento.impedimento];
  if (evento.tipo === 'impedimento-registrado') {
    const justificativa = evento.justificativa ? `: ${evento.justificativa}` : '';
    return `Impedimento registrado (${tipo}), ${ROTULO_ESTADO_DO_IMPEDIMENTO[evento.estado].toLowerCase()}, informado por ${ROTULO_ORIGEM_DO_IMPEDIMENTO[evento.origem].toLowerCase()}${justificativa}`;
  }
  if (evento.tipo === 'impedimento-alterado') {
    const mudancas = evento.alteracoes.map(({ campo, de, para }) => {
      const valor = (v: string) => (campo === 'responsavelId' ? (nomeDaPessoa?.(v) ?? v) : v);
      return `${ROTULO_CAMPO_DO_IMPEDIMENTO[campo]}: ${valor(de)} → ${valor(para)}`;
    });
    return `Impedimento (${tipo}) alterado. ${mudancas.join('; ')}`;
  }
  const { de, para, origem, justificativa } = evento;
  const passagem = `${ROTULO_ESTADO_DO_IMPEDIMENTO[de]} → ${ROTULO_ESTADO_DO_IMPEDIMENTO[para]}`;
  const motivo = justificativa ? `: ${justificativa}` : '';
  const quem = `informado por ${ROTULO_ORIGEM_DO_IMPEDIMENTO[origem].toLowerCase()}`;
  return `Impedimento (${tipo}): ${passagem}, ${quem}${motivo}`;
}

export const quando = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Cuiaba',
  });

export const nomeDoAutor = (autor: string, usuarioId: string) => {
  if (autor === 'sistema') return 'Sistema';
  if (autor === 'agricultor') return 'Agricultor(a)';
  return autor === usuarioId ? 'Você' : autor;
};

/**
 * Posições das mensagens encaminhadas para uma pessoa que ninguém respondeu ainda
 * (mesma regra da API: só a resposta de uma pessoa encerra o destaque).
 */
function pendentesDeResposta(eventos: EventoDaFichaDto[]): Set<number> {
  const pendentes = new Set<number>();
  eventos.forEach((e, i) => {
    if (e.tipo === 'mensagem-enviada' && !e.automatica) pendentes.clear();
    if (e.tipo === 'mensagem-recebida' && e.encaminhada) pendentes.add(i);
  });
  return pendentes;
}

function Descricao({ evento, contexto }: { evento: EventoDaFichaDto; contexto: Contexto }) {
  switch (evento.tipo) {
    case 'impedimento-registrado':
    case 'impedimento-alterado':
    case 'estado-do-impedimento-alterado':
      return <>{descreverImpedimento(evento, contexto)}</>;
    case 'acao-criada':
    case 'acao-alterada':
    case 'estado-da-acao-alterado':
      return <>{descreverAcao(evento, contexto)}</>;
    case 'ficha-criada':
      return <>Ficha criada {evento.origem === 'whatsapp' ? 'pelo WhatsApp' : 'pelo painel'}</>;
    case 'etapa-alterada':
      return (
        <>
          Etapa: {ROTULO_ETAPA[evento.de]} → {ROTULO_ETAPA[evento.para]}
          {evento.observacao ? ` (${evento.observacao})` : ''}
        </>
      );
    case 'ficha-atribuida':
      return (
        <>
          Atribuída a {evento.intermediarioId ?? 'instituição'} · {evento.instituicaoId}
          {evento.observacao ? ` (${evento.observacao})` : ''}
        </>
      );
    case 'boas-vindas-enviada':
      return <>Convite de boas-vindas ao WhatsApp, com consentimento confirmado</>;
    case 'documento-alterado':
      return (
        <>
          {ROTULO_DOCUMENTO[evento.documento]}: {ROTULO_SITUACAO[evento.de]} →{' '}
          {ROTULO_SITUACAO[evento.para]}
          {evento.observacao ? ` (${evento.observacao})` : ''}
        </>
      );
    case 'dado-alterado':
      return (
        <>
          {ROTULO_CAMPO[evento.campo]} {evento.acao === 'registrado' ? 'informado' : 'conferido'}
        </>
      );
    case 'mensagem-recebida':
      return (
        <>
          <strong>
            {evento.formato === 'transcricao'
              ? 'Áudio (transcrição, pode ter erros)'
              : 'Mensagem recebida'}
          </strong>
          : <span className="whitespace-pre-wrap">{evento.texto}</span>
        </>
      );
    case 'mensagem-enviada':
      return (
        <>
          <strong>{evento.automatica ? 'Resposta automática' : 'Mensagem enviada'}</strong>:{' '}
          <span className="whitespace-pre-wrap">{evento.texto}</span>
        </>
      );
  }
}

/** Tudo o que aconteceu com a família, do mais antigo ao mais novo, com autor e data. */
export function LinhaDoTempo({ eventos, usuarioId, ...contexto }: Props) {
  const pendentes = pendentesDeResposta(eventos);
  return (
    <ol className="linha-do-tempo" aria-label="Linha do tempo">
      {eventos.map((e, i) => (
        <li
          key={i}
          className={
            pendentes.has(i) ? 'sem-resposta' : e.tipo.startsWith('mensagem') ? 'mensagem' : ''
          }
        >
          <p>
            <Descricao evento={e} contexto={contexto} />
          </p>
          <small>
            {nomeDoAutor(e.autor, usuarioId)} · <time dateTime={e.em}>{quando(e.em)}</time>
            {pendentes.has(i) && (
              <span className="selo selo-erro">Aguardando resposta de uma pessoa</span>
            )}
          </small>
        </li>
      ))}
    </ol>
  );
}
