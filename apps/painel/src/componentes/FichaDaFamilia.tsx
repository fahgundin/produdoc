import {
  SituacaoDeDocumentoSchema,
  type FichaDetalheDto,
  type SituacaoDeDocumentoDto,
  type TipoDeDocumentoDto,
} from '@produdoc/contratos';
import { LinhaDoTempo } from './LinhaDoTempo';
import { RespostaAoAgricultor } from './RespostaAoAgricultor';
import { ROTULO_DOCUMENTO, ROTULO_SITUACAO } from './rotulos';

interface Props {
  ficha: FichaDetalheDto;
  usuarioId: string;
  aoAtualizar: (
    tipo: TipoDeDocumentoDto,
    situacao: SituacaoDeDocumentoDto,
    observacao?: string,
  ) => void;
  aoResponder: (texto: string) => Promise<boolean>;
  aoVoltar: () => void;
}

/** Ficha completa: o intermediário vê todos os documentos (o agricultor só vê o próximo passo). */
export function FichaDaFamilia({ ficha, usuarioId, aoAtualizar, aoResponder, aoVoltar }: Props) {
  const mudar = (tipo: TipoDeDocumentoDto, situacao: SituacaoDeDocumentoDto) => {
    const observacao =
      situacao === 'irregular'
        ? (window.prompt('Qual o problema com o documento?') ?? '')
        : undefined;
    aoAtualizar(tipo, situacao, observacao);
  };
  return (
    <section>
      <button type="button" onClick={aoVoltar}>
        ← Voltar para a fila
      </button>
      <h2>{ficha.nomeResponsavel}</h2>
      <p>
        {ficha.municipio || '—'}/{ficha.uf} · CPF {ficha.cpfMascarado ?? 'não informado'} ·{' '}
        {ficha.progresso}% conferido
      </p>
      {ficha.aguardandoResposta && (
        <p role="status" className="aviso-sem-resposta">
          Esta família pediu ajuda e ainda não foi respondida por uma pessoa.
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th>Camada</th>
            <th>Documento</th>
            <th>Situação</th>
            <th>Observação</th>
          </tr>
        </thead>
        <tbody>
          {ficha.documentos.map((d) => (
            <tr key={d.tipo}>
              <td>{d.camada}</td>
              <td>{ROTULO_DOCUMENTO[d.tipo]}</td>
              <td>
                <select
                  aria-label={`Situação de ${ROTULO_DOCUMENTO[d.tipo]}`}
                  value={d.situacao}
                  onChange={(e) => mudar(d.tipo, SituacaoDeDocumentoSchema.parse(e.target.value))}
                >
                  {SituacaoDeDocumentoSchema.options.map((s) => (
                    <option key={s} value={s}>
                      {ROTULO_SITUACAO[s]}
                    </option>
                  ))}
                </select>
              </td>
              <td>{d.observacao ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Linha do tempo</h3>
      <LinhaDoTempo eventos={ficha.eventos} usuarioId={usuarioId} />
      <RespostaAoAgricultor aoEnviar={aoResponder} />
    </section>
  );
}
