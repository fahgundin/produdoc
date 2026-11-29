import type {
  ColegaDto,
  FichaDetalheDto,
  SituacaoDeDocumentoDto,
  UsuarioDto,
} from '@produdoc/contratos';
import { ClipboardCheck, History, IdCard, MapPin, UserRound } from 'lucide-react';
import { AtendimentoSemCar } from './AtendimentoSemCar';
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
    <section className="grid gap-6">
      <div>
        <button type="button" onClick={aoVoltar}>
          {rotuloDeVoltar}
        </button>
      </div>
      <header className="flex flex-wrap items-center gap-4 rounded-xl border border-pd-border bg-white p-5 shadow-pd">
        <span
          aria-hidden
          className="grid size-14 shrink-0 place-items-center rounded-full bg-pd-green-soft text-pd-green-dark"
        >
          <UserRound className="size-7" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-2xl">{ficha.nomeResponsavel}</h2>
          <p className="m-0 mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-pd-text-muted">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4" aria-hidden />
              {ficha.municipio || '—'}/{ficha.uf}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <IdCard className="size-4" aria-hidden />
              CPF {ficha.cpfMascarado ?? 'não informado'}
            </span>
          </p>
        </div>
        <div className="w-full sm:w-56">
          <p className="m-0 mb-1 text-sm font-medium">{ficha.progresso}% conferido</p>
          <div
            role="progressbar"
            aria-label="Documentos conferidos"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={ficha.progresso}
            className="h-2 overflow-hidden rounded-full bg-pd-border"
          >
            <div className="h-full bg-pd-green-medium" style={{ width: `${ficha.progresso}%` }} />
          </div>
        </div>
      </header>
      {ficha.aguardandoResposta && (
        <p role="status" className="aviso-sem-resposta">
          {ficha.atendimentoSemCar?.etapa === 'concluido'
            ? 'Há relatos sobre o CAR para conferir, e nenhuma pessoa respondeu ainda.'
            : 'Esta família pediu ajuda e ainda não foi respondida por uma pessoa.'}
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
      <div className="rounded-xl border border-pd-border bg-white p-5 shadow-pd [&>*:first-child]:mt-0">
        <ExportarFicha exportar={aoExportar} aoFalhar={aoFalhar} />
      </div>
      {ficha.atendimentoSemCar && (
        <div className="rounded-xl border border-pd-border bg-white p-5 shadow-pd">
          <AtendimentoSemCar atendimento={ficha.atendimentoSemCar} />
        </div>
      )}
      <DadosDaFamilia
        key={ficha.id}
        dados={ficha.dadosCadastrais}
        semResposta={ficha.camposSemResposta}
        {...revisao}
      />
      <div className="rounded-xl border border-pd-border bg-white p-5 shadow-pd">
        <h3 className="mt-0 flex items-center gap-2">
          <ClipboardCheck className="size-5" aria-hidden />
          Checklist de documentos
        </h3>
        {ficha.checklist.prontidao && <Prontidao prontidao={ficha.checklist.prontidao} />}
        <p className="my-4">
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
      </div>
      <div className="rounded-xl border border-pd-border bg-white p-5 shadow-pd [&>*:first-child]:mt-0">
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
      </div>
      <div className="rounded-xl border border-pd-border bg-white p-5 shadow-pd [&>*:first-child]:mt-0">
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
      </div>
      <div className="rounded-xl border border-pd-border bg-white p-5 shadow-pd">
        <h3 className="mt-0 flex items-center gap-2">
          <History className="size-5" aria-hidden />
          Linha do tempo
        </h3>
        <LinhaDoTempo
          eventos={ficha.eventos}
          usuarioId={usuarioId}
          itens={ficha.checklist.itens}
          acoes={ficha.acoes}
          nomeDaPessoa={(id) => nomeDaPessoa(id, acoes.usuario, colegas)}
        />
      </div>
      <RespostaAoAgricultor aoEnviar={aoResponder} />
    </section>
  );
}
