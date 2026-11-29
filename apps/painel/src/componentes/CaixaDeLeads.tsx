import type {
  ColegaDto,
  FichaDetalheDto,
  LeadDto,
  ListaDeLeadsDto,
  UsuarioDto,
} from '@produdoc/contratos';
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
      <h2>Caixa de leads</h2>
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
      {caixa && caixa.itens.length === 0 && <p>Nenhum lead novo.</p>}
      {caixa && (
        <ul className="leads">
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

  return (
    <li
      aria-label={lead.nomeResponsavel}
      className={lead.semResponsavelAlemDoPrazo ? 'alerta' : ''}
    >
      <h3>
        <button type="button" disabled={ocupado} onClick={props.aoVer}>
          {lead.nomeResponsavel}
        </button>
      </h3>
      <p>
        {lead.municipio || '—'}/{lead.uf} · Primeiro contato:{' '}
        <time dateTime={lead.primeiroContatoEm}>{quando(lead.primeiroContatoEm)}</time>
      </p>
      <p>
        <strong>
          {dono
            ? `Responsável: ${nomeDoDono}`
            : lead.semResponsavelAlemDoPrazo
              ? `Sem responsável há mais de ${prazo}`
              : 'Sem responsável'}
        </strong>
      </p>
      <p>
        {coletado.cpfInformado ? 'CPF informado' : 'CPF não informado'} ·{' '}
        {coletado.documentosRecebidos} de {coletado.documentosExigidos} documentos recebidos
      </p>
      <p>Dados: {coletado.campos.map((c) => ROTULO_CAMPO[c]).join(', ') || 'nenhum ainda'}</p>
      <p>
        Validação:{' '}
        <span className="selo-cadastral">
          {lead.indicadorDeValidacao
            ? ROTULO_INDICADOR[lead.indicadorDeValidacao]
            : 'Sem relatório de validação'}
        </span>
      </p>
      {lead.pontosDeAtencao.length > 0 && (
        <details>
          <summary>
            {plural(lead.pontosDeAtencao.length, 'ponto de atenção', 'pontos de atenção')}
          </summary>
          <ul>
            {lead.pontosDeAtencao.map((p, i) => (
              <li key={i}>
                {ROTULO_ASSUNTO[p.assunto]}: {ROTULO_SITUACAO_DO_ITEM[p.situacao]}
              </li>
            ))}
          </ul>
        </details>
      )}
      {podeAgir && !descartando && (
        <div className="acoes">
          <button type="button" disabled={ocupado} onClick={props.aoAssumir}>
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
          <button type="button" disabled={ocupado} onClick={() => setDescartando(true)}>
            Descartar
          </button>
        </div>
      )}
      {podeAgir && descartando && (
        <form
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
