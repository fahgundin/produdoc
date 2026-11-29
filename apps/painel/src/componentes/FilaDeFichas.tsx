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
  if (fichas.length === 0) return <p className="vazio">{mensagemVazia}</p>;
  return (
    <div className="rolagem">
      <table className="fila">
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
                  <span className="selo selo-analise">Interpretando a história</span>
                ) : (
                  f.possivelLead && <span className="selo selo-analise">Possível lead</span>
                )}
                {f.aguardandoResposta && (
                  <span className="selo selo-erro">Aguardando resposta</span>
                )}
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
    </div>
  );
}
