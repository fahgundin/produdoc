import type {
  ColegaDto,
  FichaDetalheDto,
  SituacaoDeDocumentoDto,
  UsuarioDto,
} from '@produdoc/contratos';
import { ChecklistPorCamada } from './ChecklistPorCamada';
import { Prontidao } from './Prontidao';
import { DadosDaFamilia } from './DadosDaFamilia';
import { ExportarFicha } from './ExportarFicha';
import { useCallback, useState, type ComponentProps } from 'react';
import { AjustesDoChecklist } from './AjustesDoChecklist';
import type {
  ClienteApiAcoes,
  ClienteApiCatalogo,
  ClienteApiImpedimentos,
} from '../servicos/cliente-api';
import { LinhaDoTempo } from './LinhaDoTempo';
import { AcoesDeRegularizacao } from './AcoesDeRegularizacao';
import { ImpedimentosDaFicha } from './ImpedimentosDaFicha';
import { RespostaAoAgricultor } from './RespostaAoAgricultor';
import { nomeDaPessoa, useColegas } from './useColegas';

interface Props {
  ficha: FichaDetalheDto;
  catalogo: ClienteApiCatalogo;
  impedimentos: ClienteApiImpedimentos;
  acoes: { api: ClienteApiAcoes; usuario: UsuarioDto; listarColegas: () => Promise<ColegaDto[]> };
  aoAjustar: (ficha: FichaDetalheDto) => void;
  aoFalhar: (erro: unknown) => void;
  revisao: Omit<ComponentProps<typeof DadosDaFamilia>, 'dados' | 'semResposta'>;
  usuarioId: string;
  aoAtualizar: (itemId: string, situacao: SituacaoDeDocumentoDto, observacao?: string) => void;
  aoResponder: (texto: string) => Promise<boolean>;
  aoDevolverAoBot: () => void;
  aoExportar: ComponentProps<typeof ExportarFicha>['exportar'];
  aoVoltar: () => void;
  /** De onde a ficha foi aberta (padrão: a fila). */
  rotuloDeVoltar?: string;
}

/** Ficha completa: o intermediário vê todos os documentos (o agricultor só vê o próximo passo). */
export function FichaDaFamilia({
  ficha,
  catalogo,
  acoes,
  impedimentos,
  aoAjustar,
  aoFalhar,
  revisao,
  usuarioId,
  aoAtualizar,
  aoResponder,
  aoDevolverAoBot,
  aoExportar,
  aoVoltar,
  rotuloDeVoltar = '← Voltar para a fila',
}: Props) {
  const [ajuste, setAjuste] = useState<ComponentProps<typeof AjustesDoChecklist>['acao']>();
  // Os nomes de quem responde pelas ações aparecem nas ações e na linha do tempo: a lista é carregada
  // uma vez, se a ficha já tem ações ou quando um formulário de ação abre.
  const [formularioDeAcao, setFormularioDeAcao] = useState(false);
  const precisaDeColegas =
    formularioDeAcao || (ficha.acoes?.length ?? 0) > 0 || (ficha.impedimentos?.length ?? 0) > 0;
  const { colegas, indisponiveis } = useColegas(acoes.listarColegas, precisaDeColegas, aoFalhar);
  const aoPrecisarDeColegas = useCallback(() => setFormularioDeAcao(true), []);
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
      <ExportarFicha exportar={aoExportar} aoFalhar={aoFalhar} />
      <DadosDaFamilia
        key={ficha.id}
        dados={ficha.dadosCadastrais}
        semResposta={ficha.camposSemResposta}
        {...revisao}
      />
      <h3>Checklist de documentos</h3>
      {ficha.checklist.prontidao && <Prontidao prontidao={ficha.checklist.prontidao} />}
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
      <ChecklistPorCamada
        checklist={ficha.checklist}
        bloqueado={Boolean(ajuste)}
        aoMudar={mudar}
        aoDispensar={(itemId) => setAjuste({ dispensar: itemId })}
      />
      <AcoesDeRegularizacao
        ficha={ficha}
        api={acoes.api}
        usuario={acoes.usuario}
        colegas={colegas}
        colegasIndisponiveis={indisponiveis}
        aoPrecisarDeColegas={aoPrecisarDeColegas}
        aoAlterar={aoAjustar}
        aoFalhar={aoFalhar}
      />
      <ImpedimentosDaFicha
        ficha={ficha}
        api={impedimentos}
        usuario={acoes.usuario}
        colegas={colegas}
        colegasIndisponiveis={indisponiveis}
        aoPrecisarDeColegas={aoPrecisarDeColegas}
        aoAlterar={aoAjustar}
        aoFalhar={aoFalhar}
      />
      <h3>Linha do tempo</h3>
      <LinhaDoTempo
        eventos={ficha.eventos}
        usuarioId={usuarioId}
        itens={ficha.checklist.itens}
        acoes={ficha.acoes}
        nomeDaPessoa={(id) => nomeDaPessoa(id, acoes.usuario, colegas)}
      />
      <RespostaAoAgricultor aoEnviar={aoResponder} />
    </section>
  );
}
