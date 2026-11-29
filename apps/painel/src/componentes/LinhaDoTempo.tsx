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
  ROTULO_ESTADO_DA_ACAO,
  ROTULO_ETAPA,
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
          : {evento.texto}
        </>
      );
    case 'mensagem-enviada':
      return (
        <>
          <strong>{evento.automatica ? 'Resposta automática' : 'Mensagem enviada'}</strong>:{' '}
          {evento.texto}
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
            {pendentes.has(i) && <strong> · Aguardando resposta de uma pessoa</strong>}
          </small>
        </li>
      ))}
    </ol>
  );
}
