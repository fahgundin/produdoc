import {
  SituacaoDeDocumentoSchema,
  type FichaDetalheDto,
  type SituacaoDeDocumentoDto,
} from '@produdoc/contratos';
import { DadosDaFamilia } from './DadosDaFamilia';
import { useState, type ComponentProps } from 'react';
import { AjustesDoChecklist } from './AjustesDoChecklist';
import type { ClienteApiCatalogo } from '../servicos/cliente-api';
import { LinhaDoTempo } from './LinhaDoTempo';
import { RespostaAoAgricultor } from './RespostaAoAgricultor';
import { ROTULO_SITUACAO } from './rotulos';

interface Props {
  ficha: FichaDetalheDto;
  catalogo: ClienteApiCatalogo;
  aoAjustar: (ficha: FichaDetalheDto) => void;
  aoFalhar: (erro: unknown) => void;
  revisao: Omit<ComponentProps<typeof DadosDaFamilia>, 'dados' | 'semResposta'>;
  usuarioId: string;
  aoAtualizar: (itemId: string, situacao: SituacaoDeDocumentoDto, observacao?: string) => void;
  aoResponder: (texto: string) => Promise<boolean>;
  aoDevolverAoBot: () => void;
  aoVoltar: () => void;
  /** De onde a ficha foi aberta (padrão: a fila). */
  rotuloDeVoltar?: string;
}

/** Ficha completa: o intermediário vê todos os documentos (o agricultor só vê o próximo passo). */
export function FichaDaFamilia({
  ficha,
  catalogo,
  aoAjustar,
  aoFalhar,
  revisao,
  usuarioId,
  aoAtualizar,
  aoResponder,
  aoDevolverAoBot,
  aoVoltar,
  rotuloDeVoltar = '← Voltar para a fila',
}: Props) {
  const [ajuste, setAjuste] = useState<ComponentProps<typeof AjustesDoChecklist>['acao']>();
  const mudar = (itemId: string, situacao: SituacaoDeDocumentoDto) => {
    const observacao =
      situacao === 'irregular'
        ? (window.prompt('Qual o problema com o documento?') ?? '')
        : undefined;
    aoAtualizar(itemId, situacao, observacao);
  };
  return (
    <section>
      <button type="button" onClick={aoVoltar}>
        {rotuloDeVoltar}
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
      {ficha.botPausadoAte && new Date(ficha.botPausadoAte) > new Date() && (
        <p role="status">
          O bot está pausado nesta conversa até{' '}
          {new Date(ficha.botPausadoAte).toLocaleString('pt-BR')}.{' '}
          <button type="button" onClick={aoDevolverAoBot}>
            Devolver ao bot
          </button>
        </p>
      )}
      <DadosDaFamilia
        key={ficha.id}
        dados={ficha.dadosCadastrais}
        semResposta={ficha.camposSemResposta}
        {...revisao}
      />
      <h3>Checklist de documentos</h3>
      <p>
        <button type="button" disabled={Boolean(ajuste)} onClick={() => setAjuste('acrescentar')}>
          Acrescentar requisito
        </button>{' '}
        <button type="button" disabled={Boolean(ajuste)} onClick={() => setAjuste('reaplicar')}>
          Reaplicar modelo
        </button>
      </p>
      {ajuste && (
        <AjustesDoChecklist
          ficha={ficha}
          api={catalogo}
          acao={ajuste}
          aoFalhar={aoFalhar}
          aoAlterar={(atualizada) => {
            aoAjustar(atualizada);
            setAjuste(undefined);
          }}
          aoCancelar={() => setAjuste(undefined)}
        />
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
          {ficha.checklist.itens.map((d) => (
            <tr key={d.id}>
              <td>{d.camada}</td>
              <td>{d.nome}</td>
              <td>
                <select
                  aria-label={`Situação de ${d.nome}`}
                  disabled={d.dispensa !== null || Boolean(ajuste)}
                  value={d.situacao}
                  onChange={(e) => mudar(d.id, SituacaoDeDocumentoSchema.parse(e.target.value))}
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
                      disabled={Boolean(ajuste)}
                      onClick={() => setAjuste({ dispensar: d.id })}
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
      <h3>Linha do tempo</h3>
      <LinhaDoTempo eventos={ficha.eventos} usuarioId={usuarioId} />
      <RespostaAoAgricultor aoEnviar={aoResponder} />
    </section>
  );
}
