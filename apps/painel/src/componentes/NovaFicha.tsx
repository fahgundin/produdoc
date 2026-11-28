import type { CriarFichaEntradaDto, FichaDetalheDto } from '@produdoc/contratos';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ErroDaApi, sessaoExpirou, type ClienteApi } from '../servicos/cliente-api';

type Campo = 'nomeResponsavel' | 'telefone' | 'cpf' | 'municipio' | 'uf' | 'consentimento';
type Erros = Partial<Record<Campo, string>>;

/** Resultado do envio das boas-vindas, para o aviso mostrado depois de criar a ficha. */
export type BoasVindas =
  | 'nao-solicitada'
  | 'enviada'
  | {
      falhou: string;
      /** O erro original, para o painel tratar sessão vencida. */ causa?: unknown;
    };

export interface FichaCriada {
  ficha: FichaDetalheDto;
  boasVindas: BoasVindas;
}

/** Código de erro do contrato → campo do formulário onde ele deve aparecer. */
const CAMPO_DO_CODIGO: Record<string, Campo> = {
  NOME_INVALIDO: 'nomeResponsavel',
  TELEFONE_INVALIDO: 'telefone',
  TELEFONE_JA_CADASTRADO: 'telefone',
  CPF_INVALIDO: 'cpf',
  UF_INVALIDA: 'uf',
};

/** Texto para quando o contrato só diz "este campo está inválido" (ENTRADA_INVALIDA). */
const TEXTO_DO_CAMPO: Record<Exclude<Campo, 'consentimento'>, string> = {
  nomeResponsavel: 'Informe o nome com pelo menos 2 letras',
  telefone: 'Informe o celular com DDD',
  cpf: 'CPF inválido',
  municipio: 'Informe o município',
  uf: 'Informe a UF com duas letras',
};

const CAMPOS_DO_CONTRATO = Object.keys(TEXTO_DO_CAMPO);

/** Ordem do formulário: o primeiro campo com erro recebe o foco. */
const ORDEM: readonly Campo[] = [
  'nomeResponsavel',
  'telefone',
  'cpf',
  'municipio',
  'uf',
  'consentimento',
];

/**
 * Traduz o erro da API em erros por campo. Em ENTRADA_INVALIDA usa `campos` (ou, na falta, a mensagem "campo: motivo; ...").
 * Devolve `null` se o erro não é de nenhum campo (o formulário mostra a mensagem geral).
 */
export function errosPorCampo(e: ErroDaApi): Erros | null {
  const campo = CAMPO_DO_CODIGO[e.codigo];
  if (campo) return { [campo]: e.message };
  if (e.codigo !== 'ENTRADA_INVALIDA') return null;
  // A API manda `campos` estruturados; a mensagem em texto livre é só o plano B (API mais antiga).
  const nomes =
    e.campos.length > 0
      ? e.campos.map((c) => c.campo.split('.')[0] ?? '')
      : e.message.split('; ').map((trecho) => trecho.split(':')[0]?.trim() ?? '');
  const erros: Erros = {};
  for (const nome of nomes) {
    if (CAMPOS_DO_CONTRATO.includes(nome)) {
      erros[nome as Exclude<Campo, 'consentimento'>] =
        TEXTO_DO_CAMPO[nome as keyof typeof TEXTO_DO_CAMPO];
    }
  }
  return Object.keys(erros).length > 0 ? erros : null;
}

export function mensagemDeConclusao({ ficha, boasVindas }: FichaCriada): string {
  const base = `Ficha de ${ficha.nomeResponsavel} criada.`;
  if (boasVindas === 'enviada') return `${base} Boas-vindas enviadas pelo WhatsApp.`;
  if (boasVindas === 'nao-solicitada') return base;
  return `${base} Não foi possível enviar as boas-vindas: ${boasVindas.falhou}`;
}

interface Props {
  api: Pick<ClienteApi, 'criarFicha' | 'enviarBoasVindas'>;
  aoConcluir: (resultado: FichaCriada) => void;
  aoCancelar: () => void;
  /** Erro que não é de campo nenhum e que o painel trata em geral (ex.: sessão vencida). */
  aoFalhar: (e: unknown) => void;
}

/**
 * Cadastro de uma família atendida pessoalmente: só os campos mínimos do contrato `CriarFichaEntrada`.
 * Convidar a família para o WhatsApp é opcional e só acontece com o consentimento confirmado por quem atende.
 */
export function NovaFicha({ api, aoConcluir, aoCancelar, aoFalhar }: Props) {
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [cpf, setCpf] = useState('');
  const [municipio, setMunicipio] = useState('');
  const [uf, setUf] = useState('MT');
  const [convidar, setConvidar] = useState(false);
  const [consentimento, setConsentimento] = useState(false);
  const [erros, setErros] = useState<Erros>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const campos = useRef<Partial<Record<Campo, HTMLInputElement | null>>>({});

  // Depois de uma tentativa com erro, o foco vai para o primeiro campo inválido.
  useEffect(() => {
    const primeiro = ORDEM.find((c) => erros[c]);
    if (primeiro) campos.current[primeiro]?.focus();
  }, [erros]);

  const validarLocalmente = (): Erros => {
    const e: Erros = {};
    if (!nome.trim()) e.nomeResponsavel = TEXTO_DO_CAMPO.nomeResponsavel;
    if (!telefone.trim()) e.telefone = TEXTO_DO_CAMPO.telefone;
    if (!municipio.trim()) e.municipio = TEXTO_DO_CAMPO.municipio;
    if (!uf.trim()) e.uf = TEXTO_DO_CAMPO.uf;
    if (convidar && !consentimento) {
      e.consentimento = 'Confirme que a família autorizou receber mensagens neste número';
    }
    return e;
  };

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    setErroGeral(null);
    const locais = validarLocalmente();
    setErros(locais);
    if (Object.keys(locais).length > 0) return;

    const entrada: CriarFichaEntradaDto = {
      nomeResponsavel: nome.trim(),
      telefone: telefone.trim(),
      municipio: municipio.trim(),
      uf: uf.trim().toUpperCase(),
      ...(cpf.trim() ? { cpf: cpf.trim() } : {}),
    };

    setEnviando(true);
    try {
      let ficha: FichaDetalheDto;
      try {
        ficha = await api.criarFicha(entrada);
      } catch (falha) {
        const doCampo = falha instanceof ErroDaApi && !sessaoExpirou(falha) && errosPorCampo(falha);
        if (doCampo) setErros(doCampo);
        else if (falha instanceof ErroDaApi && !sessaoExpirou(falha)) setErroGeral(falha.message);
        else aoFalhar(falha);
        return;
      }

      let boasVindas: BoasVindas = 'nao-solicitada';
      if (convidar) {
        try {
          await api.enviarBoasVindas(ficha.id, true);
          boasVindas = 'enviada';
        } catch (falha) {
          // A ficha já existe: o painel avisa que o convite não saiu (e oferece tentar de novo), mesmo se a sessão venceu.
          boasVindas = {
            falhou: falha instanceof Error ? falha.message : String(falha),
            causa: falha,
          };
        }
      }
      aoConcluir({ ficha, boasVindas });
    } finally {
      setEnviando(false);
    }
  };

  const campo = (
    id: Exclude<Campo, 'consentimento'>,
    rotulo: string,
    valor: string,
    mudar: (v: string) => void,
    extra: {
      type?: string;
      autoComplete?: string;
      maxLength?: number;
      dica?: string;
      obrigatorio?: boolean;
    } = {},
  ) => (
    <div className="campo">
      <label>
        {rotulo}
        <input
          ref={(el) => {
            campos.current[id] = el;
          }}
          value={valor}
          aria-required={extra.obrigatorio ? true : undefined}
          onChange={(e) => mudar(e.target.value)}
          aria-invalid={erros[id] ? true : undefined}
          aria-describedby={erros[id] ? `erro-${id}` : undefined}
          type={extra.type ?? 'text'}
          autoComplete={extra.autoComplete ?? 'off'}
          maxLength={extra.maxLength}
          placeholder={extra.dica}
        />
      </label>
      {erros[id] && (
        <span id={`erro-${id}`} role="alert">
          {erros[id]}
        </span>
      )}
    </div>
  );

  return (
    <form onSubmit={(e) => void enviar(e)} className="entrada" noValidate>
      <h2>Nova família</h2>
      <p>Para quem você atendeu pessoalmente. A ficha fica na sua instituição.</p>
      {campo('nomeResponsavel', 'Nome do responsável', nome, setNome, { obrigatorio: true })}
      {campo('telefone', 'Celular (WhatsApp)', telefone, setTelefone, {
        type: 'tel',
        autoComplete: 'tel',
        obrigatorio: true,
        dica: '(65) 99999-0000',
      })}
      {campo('cpf', 'CPF (opcional)', cpf, setCpf)}
      {campo('municipio', 'Município', municipio, setMunicipio, { obrigatorio: true })}
      {campo('uf', 'UF', uf, setUf, { maxLength: 2, obrigatorio: true })}
      <fieldset>
        <legend>WhatsApp</legend>
        <label className="opcao">
          <input
            type="checkbox"
            checked={convidar}
            onChange={(e) => {
              setConvidar(e.target.checked);
              if (!e.target.checked) setConsentimento(false);
            }}
          />
          Enviar mensagem de boas-vindas ao celular cadastrado
        </label>
        {convidar && (
          <label className="opcao">
            <input
              type="checkbox"
              ref={(el) => {
                campos.current.consentimento = el;
              }}
              aria-required
              checked={consentimento}
              onChange={(e) => setConsentimento(e.target.checked)}
              aria-invalid={erros.consentimento ? true : undefined}
              aria-describedby={erros.consentimento ? 'erro-consentimento' : undefined}
            />
            A família autorizou receber mensagens neste número
          </label>
        )}
        {erros.consentimento && (
          <span id="erro-consentimento" role="alert">
            {erros.consentimento}
          </span>
        )}
      </fieldset>
      {erroGeral && <p role="alert">{erroGeral}</p>}
      <button type="submit" disabled={enviando}>
        {enviando ? 'Criando…' : 'Criar ficha'}
      </button>
      <button type="button" onClick={aoCancelar} disabled={enviando}>
        Cancelar
      </button>
    </form>
  );
}
