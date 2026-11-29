import type { FichaResumoDto } from '@produdoc/contratos';
import { ROTULO_SITUACAO } from './rotulos';

interface Props {
  fichas: FichaResumoDto[];
  aoSelecionar: (id: string) => void;
  mensagemVazia?: string;
}

/** Fila do intermediário: quem pediu ajuda e quem tem problema aparece primeiro (ordem vem da API). */
export function FilaDeFichas({
  fichas,
  aoSelecionar,
  mensagemVazia = 'Nenhuma família na fila.',
}: Props) {
  if (fichas.length === 0) return <p>{mensagemVazia}</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>Família</th>
          <th>Município</th>
          <th>Próximo passo</th>
          <th>Progresso</th>
          <th>Origem</th>
        </tr>
      </thead>
      <tbody>
        {fichas.map((f) => (
          <tr
            key={f.id}
            onClick={() => aoSelecionar(f.id)}
            className={
              f.aguardandoResposta
                ? 'sem-resposta'
                : f.proximoPasso?.situacao === 'irregular'
                  ? 'alerta'
                  : ''
            }
          >
            <td>
              <button type="button" onClick={() => aoSelecionar(f.id)}>
                {f.nomeResponsavel}
              </button>
              {f.interpretandoHistoria ? (
                <strong> · Interpretando a história</strong>
              ) : (
                f.possivelLead && <strong> · Possível lead</strong>
              )}
              {f.aguardandoResposta && <strong> · Aguardando resposta</strong>}
            </td>
            <td>
              {f.municipio || '—'}/{f.uf}
            </td>
            <td>
              {f.proximoPasso
                ? `${f.proximoPasso.nome} (${ROTULO_SITUACAO[f.proximoPasso.situacao]})`
                : f.progresso < 100
                  ? 'Aguardando conferência'
                  : 'Documentos conferidos'}
            </td>
            <td>{f.progresso}%</td>
            <td>{f.origem === 'whatsapp' ? 'WhatsApp' : 'Painel'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
