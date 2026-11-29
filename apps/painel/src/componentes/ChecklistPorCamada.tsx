import {
  SituacaoDeDocumentoSchema,
  type FichaDetalheDto,
  type ItemDoChecklistDto,
  type SituacaoDeDocumentoDto,
} from '@produdoc/contratos';
import { ROTULO_CAMADA, ROTULO_SITUACAO } from './rotulos';

interface Props {
  checklist: FichaDetalheDto['checklist'];
  /** Há um ajuste de checklist aberto: nada muda enquanto ele não termina. */
  bloqueado: boolean;
  aoMudar: (itemId: string, situacao: SituacaoDeDocumentoDto) => void;
  aoDispensar: (itemId: string) => void;
}

/** Só endereço da web vira link; o resto não é clicável. */
const ehEnderecoDaWeb = (link: string) => /^https?:\/\//i.test(link);

/** Onde a pendência se resolve: o que está cadastrado no requisito, sem completar o que falta. */
function OndeResolver({ item }: { item: ItemDoChecklistDto }) {
  const link = item.linkDeReferencia;
  return (
    <>
      <p>{item.orgaoEmissor ?? 'Órgão emissor não informado'}</p>
      <p>
        {link && ehEnderecoDaWeb(link) ? (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            aria-label={`Documentação de referência de ${item.nome}`}
          >
            Documentação de referência
          </a>
        ) : (
          'Sem link de referência'
        )}
      </p>
    </>
  );
}

/** O checklist da ficha agrupado pelas camadas de documentos. */
export function ChecklistPorCamada({ checklist, bloqueado, aoMudar, aoDispensar }: Props) {
  const camadas = [...new Set(checklist.itens.map((i) => i.camada))].sort((a, b) => a - b);
  return (
    <>
      {camadas.map((camada) => {
        const titulo = `camada-${camada}`;
        const contagem = checklist.prontidao?.camadas.find((c) => c.camada === camada);
        return (
          <section key={camada} className="camada" aria-labelledby={titulo}>
            <h4 id={titulo}>
              {camada}. {ROTULO_CAMADA[camada]}
            </h4>
            {contagem && (
              <p>
                {contagem.conferidos} de {contagem.exigidos}{' '}
                {contagem.exigidos === 1 ? 'conferido' : 'conferidos'}
              </p>
            )}
            <div className="rolagem">
              <table>
                <thead>
                  <tr>
                    <th>Documento</th>
                    <th>Onde resolver</th>
                    <th>Situação</th>
                    <th>Observação</th>
                  </tr>
                </thead>
                <tbody>
                  {checklist.itens
                    .filter((d) => d.camada === camada)
                    .map((d) => (
                      <tr key={d.id}>
                        <td>{d.nome}</td>
                        <td>
                          <OndeResolver item={d} />
                        </td>
                        <td>
                          <select
                            aria-label={`Situação de ${d.nome}`}
                            data-situacao={d.situacao}
                            disabled={d.dispensa !== null || bloqueado}
                            value={d.situacao}
                            onChange={(e) =>
                              aoMudar(d.id, SituacaoDeDocumentoSchema.parse(e.target.value))
                            }
                          >
                            {SituacaoDeDocumentoSchema.options.map((s) => (
                              <option key={s} value={s}>
                                {ROTULO_SITUACAO[s]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          {d.dispensa ? `Dispensado: ${d.dispensa.motivo}` : (d.observacao ?? '')}
                          {!d.dispensa && (
                            <>
                              {' '}
                              <button
                                type="button"
                                disabled={bloqueado}
                                onClick={() => aoDispensar(d.id)}
                              >
                                Dispensar {d.nome}
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </>
  );
}
