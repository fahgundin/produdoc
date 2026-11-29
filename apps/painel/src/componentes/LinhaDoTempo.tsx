import type { EventoDaFichaDto } from '@produdoc/contratos';
import { ROTULO_CAMPO, ROTULO_DOCUMENTO, ROTULO_ETAPA, ROTULO_SITUACAO } from './rotulos';

interface Props {
  eventos: EventoDaFichaDto[];
  /** Quem está logado: o autor aparece como "Você". */
  usuarioId: string;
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

function Descricao({ evento }: { evento: EventoDaFichaDto }) {
  switch (evento.tipo) {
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
export function LinhaDoTempo({ eventos, usuarioId }: Props) {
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
            <Descricao evento={e} />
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
