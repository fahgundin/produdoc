import type {
  ColegaDto,
  FichaDetalheDto,
  LeadDto,
  ListaDeLeadsDto,
  UsuarioDto,
} from '@produdoc/contratos';
import {
  CalendarClock,
  FileText,
  Inbox,
  ListChecks,
  MapPin,
  ShieldAlert,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { sessaoExpirou, type ClienteApi } from '../servicos/cliente-api';
import { quando } from './LinhaDoTempo';
import { ROTULO_ASSUNTO, ROTULO_CAMPO, ROTULO_INDICADOR, ROTULO_SITUACAO_DO_ITEM } from './rotulos';

interface Props {
  api: ClienteApi;
  usuario: UsuarioDto;
  aoAbrir: (ficha: FichaDetalheDto) => void;
  /** Uma nova ação começou: a mensagem de erro anterior pode sair da tela. */
  aoAgir: () => void;
  aoFalhar: (erro: unknown) => void;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Leads vindos do WhatsApp: quem atende assume, o administrador distribui, e dá para descartar. */
export function CaixaDeLeads({ api, usuario, aoAbrir, aoAgir, aoFalhar }: Props) {
  const [caixa, setCaixa] = useState<ListaDeLeadsDto>();
  const [colegas, setColegas] = useState<ColegaDto[]>([]);
  const [falhou, setFalhou] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string>();
  /** Resposta que chega depois de o usuário sair da caixa é descartada. */
  const naTela = useRef(true);

  const carregar = useCallback(async () => {
    try {
      const nova = await api.listarLeads();
      if (!naTela.current) return;
      setCaixa(nova);
      setFalhou(false);
    } catch (erro) {
      if (!naTela.current) return;
      setFalhou(true);
      aoFalhar(erro);
    }
  }, [api, aoFalhar]);

  useEffect(() => {
    naTela.current = true;
    void carregar();
    api
      .listarColegas()
      .then((lista) => naTela.current && setColegas(lista))
      .catch((erro: unknown) => naTela.current && aoFalhar(erro));
    return () => {
      naTela.current = false;
    };
  }, [api, carregar, aoFalhar]);

  /** Uma ação por vez. Se falhar, a caixa é relida: outra pessoa pode ter mexido no lead. */
  const agir = async (
    acao: () => Promise<FichaDetalheDto>,
    depois: (f: FichaDetalheDto) => void,
  ) => {
    setOcupado(true);
    setAviso(undefined);
    aoAgir();
    try {
      const ficha = await acao();
      if (naTela.current) depois(ficha);
    } catch (erro) {
      if (!naTela.current) return;
      aoFalhar(erro);
      if (!sessaoExpirou(erro)) await carregar();
    } finally {
      if (naTela.current) setOcupado(false);
    }
  };

  const concluir = (mensagem: string) => () => {
    setAviso(mensagem);
    void carregar();
  };

  const atrasados = caixa?.itens.filter((l) => l.semResponsavelAlemDoPrazo).length ?? 0;
  const prazo = plural(caixa?.diasParaAlerta ?? 0, 'dia', 'dias');

  return (
    <section>
      <h1 className="mt-0 flex items-center gap-2">
        <Inbox className="size-6 text-pd-green-dark" aria-hidden />
        Caixa de leads
      </h1>
      {aviso && <p role="status">{aviso}</p>}
      {falhou && (
        <p>
          Não foi possível carregar os leads.{' '}
          <button type="button" onClick={() => void carregar()}>
            Tentar de novo
          </button>
        </p>
      )}
      {!caixa && !falhou && <p aria-busy="true">Carregando leads…</p>}
      {atrasados > 0 && (
        <p className="aviso-sem-resposta">
          {plural(atrasados, 'lead', 'leads')} sem responsável há mais de {prazo}.
        </p>
      )}
      {caixa && caixa.itens.length === 0 && <p className="vazio">Nenhum lead novo.</p>}
      {caixa && (
        <ul className="leads grid gap-4 xl:grid-cols-2">
          {caixa.itens.map((lead) => (
            <Lead
              key={lead.id}
              lead={lead}
              prazo={prazo}
              usuario={usuario}
              colegas={colegas}
              ocupado={ocupado}
              aoVer={() => void agir(() => api.buscarFicha(lead.id), aoAbrir)}
              aoAssumir={() => void agir(() => api.assumirLead(lead.id), aoAbrir)}
              aoAtribuir={(colega) =>
                void agir(
                  () => api.atribuirLead(lead.id, colega.id),
                  concluir(`${lead.nomeResponsavel}: atendimento atribuído a ${colega.nome}.`),
                )
              }
              aoDescartar={(motivo) =>
                void agir(
                  () => api.descartarLead(lead.id, motivo),
                  concluir(`O lead de ${lead.nomeResponsavel} foi descartado.`),
                )
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}

interface PropsDoLead {
  lead: LeadDto;
  prazo: string;
  usuario: UsuarioDto;
  colegas: ColegaDto[];
  ocupado: boolean;
  aoVer: () => void;
  aoAssumir: () => void;
  aoAtribuir: (colega: ColegaDto) => void;
  aoDescartar: (motivo: string) => void;
}

function Lead(props: PropsDoLead) {
  const { lead, prazo, usuario, colegas, ocupado } = props;
  const [colegaId, setColegaId] = useState('');
  const [descartando, setDescartando] = useState(false);
  const [motivo, setMotivo] = useState('');

  const administra = usuario.papel === 'administrador-da-instituicao';
  const dono = lead.intermediarioId;
  // A mesma regra da API: lead de um colega só muda pelas mãos dele ou do administrador.
  const podeAgir = !dono || dono === usuario.id || administra;
  const candidatos = colegas.filter((c) => c.id !== usuario.id && c.id !== dono);
  const colega = candidatos.find((c) => c.id === colegaId);
  const nomeDoDono =
    dono === usuario.id ? 'Você' : (colegas.find((c) => c.id === dono)?.nome ?? dono);
  const { coletado } = lead;

  const iniciais = lead.nomeResponsavel
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  const linha = 'flex items-start gap-3 py-3 text-sm';
  const icone = 'mt-0.5 size-4 shrink-0 text-pd-text-muted';

  return (
    <li
      aria-label={lead.nomeResponsavel}
      className={`overflow-hidden rounded-xl border border-pd-border bg-white shadow-pd ${
        lead.semResponsavelAlemDoPrazo ? 'border-l-4 border-l-pd-warning' : ''
      }`}
    >
      <div className="flex flex-wrap items-start gap-3 p-4">
        <span
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-full bg-pd-green-soft font-semibold text-pd-green-dark"
        >
          {iniciais}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="m-0 text-base">
            <button type="button" disabled={ocupado} onClick={props.aoVer}>
              {lead.nomeResponsavel}
            </button>
          </h3>
          <p className="m-0 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-pd-text-muted">
            <span className="inline-flex items-start gap-1">
              <MapPin className="size-4 shrink-0" aria-hidden />
              <span>
                {lead.municipio || '—'}/{lead.uf}
              </span>
            </span>
            <span className="inline-flex items-start gap-1">
              <CalendarClock className="size-4 shrink-0" aria-hidden />
              <span>
                Primeiro contato:{' '}
                <time dateTime={lead.primeiroContatoEm}>{quando(lead.primeiroContatoEm)}</time>
              </span>
            </span>
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
            dono
              ? 'bg-pd-ok-bg text-pd-ok-text'
              : lead.semResponsavelAlemDoPrazo
                ? 'bg-pd-error-bg text-pd-error-text'
                : 'bg-pd-warning-bg text-pd-warning-text'
          }`}
        >
          {dono ? (
            <UserCheck className="size-3.5" aria-hidden />
          ) : (
            <UserPlus className="size-3.5" aria-hidden />
          )}
          <span>
            {dono
              ? `Responsável: ${nomeDoDono}`
              : lead.semResponsavelAlemDoPrazo
                ? `Sem responsável há mais de ${prazo}`
                : 'Sem responsável'}
          </span>
        </span>
      </div>
      <div className="divide-y divide-pd-border border-t border-pd-border px-4">
        <p className={`${linha} m-0`}>
          <FileText className={icone} aria-hidden />
          <span>
            {coletado.cpfInformado ? 'CPF informado' : 'CPF não informado'} ·{' '}
            {coletado.documentosRecebidos} de {coletado.documentosExigidos} documentos recebidos
          </span>
        </p>
        <p className={`${linha} m-0`}>
          <ListChecks className={icone} aria-hidden />
          <span>
            Dados: {coletado.campos.map((c) => ROTULO_CAMPO[c]).join(', ') || 'nenhum ainda'}
          </span>
        </p>
        <p className={`${linha} m-0 items-center`}>
          {lead.indicadorDeValidacao === 'precisa-de-atencao' ? (
            <ShieldAlert className={icone} aria-hidden />
          ) : lead.indicadorDeValidacao === 'pronto' ? (
            <ShieldCheck className={icone} aria-hidden />
          ) : (
            <Shield className={icone} aria-hidden />
          )}
          <span>Validação:</span>
          <span
            className={`selo m-0 ms-0 ${
              lead.indicadorDeValidacao === 'pronto'
                ? 'selo-ok'
                : lead.indicadorDeValidacao
                  ? 'selo-pendente'
                  : ''
            }`}
          >
            {lead.indicadorDeValidacao
              ? ROTULO_INDICADOR[lead.indicadorDeValidacao]
              : 'Sem relatório de validação'}
          </span>
        </p>
        {lead.pontosDeAtencao.length > 0 && (
          <details className="py-3 text-sm">
            <summary className="cursor-pointer font-medium">
              {plural(lead.pontosDeAtencao.length, 'ponto de atenção', 'pontos de atenção')}
            </summary>
            <ul className="m-0 mt-2 grid list-disc gap-1 pl-5 text-pd-text-muted">
              {lead.pontosDeAtencao.map((p, i) => (
                <li key={i}>
                  {ROTULO_ASSUNTO[p.assunto]}: {ROTULO_SITUACAO_DO_ITEM[p.situacao]}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      {podeAgir && !descartando && (
        <div className="acoes flex flex-wrap items-end gap-3 border-t border-pd-border bg-pd-bg px-4 py-3">
          <button
            type="button"
            className="primario inline-flex items-center gap-2"
            disabled={ocupado}
            onClick={props.aoAssumir}
          >
            <UserCheck className="size-4" aria-hidden />
            Assumir
          </button>
          {administra && (
            <>
              <label>
                Atribuir a{' '}
                <select value={colegaId} onChange={(e) => setColegaId(e.target.value)}>
                  <option value="">Escolha uma pessoa</option>
                  {candidatos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={ocupado || !colega}
                onClick={() => colega && props.aoAtribuir(colega)}
              >
                Atribuir
              </button>
            </>
          )}
          <button
            type="button"
            className="ml-auto inline-flex items-center gap-2"
            disabled={ocupado}
            onClick={() => setDescartando(true)}
          >
            <Trash2 className="size-4" aria-hidden />
            Descartar
          </button>
        </div>
      )}
      {podeAgir && descartando && (
        <form
          className="grid gap-3 border-t border-pd-border bg-pd-bg p-4"
          onSubmit={(e) => {
            e.preventDefault();
            props.aoDescartar(motivo.trim());
          }}
        >
          <label>
            Motivo do descarte
            <textarea
              required
              rows={2}
              maxLength={500}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </label>
          <div className="acoes">
            <button type="submit" disabled={ocupado || !motivo.trim()}>
              Confirmar descarte
            </button>
            <button type="button" disabled={ocupado} onClick={() => setDescartando(false)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </li>
  );
}
