import {
  Cpf,
  ErroDeDominio,
  NOMES_DOS_CAMPOS,
  municipioCitado,
  type FichaFamilia,
  type NomeDoCampo,
} from '@produdoc/dominio';
import type { ExtratorDeDados, PoliticaDeExtracaoExterna } from '../portas/extrator-de-dados';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';

/** Abaixo disto, o valor entra como rascunho marcado para o intermediário revisar. */
export const LIMIAR_DE_CONFIANCA = 0.7;

export interface EntradaRegistrarRelato {
  fichaId: string;
  /** O que o agricultor falou: texto digitado ou transcrição do áudio. */
  texto: string;
  origem: 'audio' | 'texto';
  referenciaDoAudio?: string;
  /** O texto responde à pergunta sobre este campo (#12). */
  perguntado?: NomeDoCampo;
}

/** Até aqui é resposta curta: lida pelo extrator local, sem mandar nada a terceiros. */
const PALAVRAS_DE_UMA_RESPOSTA_CURTA = 8;

export interface ResultadoDoRelato {
  registrados: NomeDoCampo[];
  /** Subconjunto de `registrados` com confiança baixa. */
  paraRevisar: NomeDoCampo[];
  /** Sugestões descartadas: campo já conferido pelo intermediário ou valor inválido. */
  ignorados: NomeDoCampo[];
  /** Campos que o agricultor disse não saber. */
  naoSabe: NomeDoCampo[];
  extracaoFalhou: boolean;
}

const vazio = (): ResultadoDoRelato => ({
  registrados: [],
  paraRevisar: [],
  ignorados: [],
  naoSabe: [],
  extracaoFalhou: false,
});

/** Marca de áudio sem transcrição (ex.: "[áudio recebido ...]") ou fala curta demais. */
const semConteudo = (texto: string) => texto.trim().length < 3 || texto.trim().startsWith('[');

/**
 * O agricultor contou algo (texto ou áudio): extrai os dados cadastrais ainda vazios (ou contestados, #13) e os guarda como
 * rascunho, com a origem do relato. Nunca sobrescreve dado conferido (o domínio recusa e aqui só se
 * descarta a sugestão). Falha do extrator não derruba o atendimento: o relato só deixa de ser lido.
 * A extração é uma chamada de rede: depois dela a ficha é relida, para não apagar o que o painel ou o
 * webhook gravaram nesse intervalo.
 */
export class RegistrarRelatoDoAgricultor {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly extrator: ExtratorDeDados,
    private readonly relogio: Relogio,
    /** Extrator de terceiros: só é usado para a ficha que a política permitir. */
    private readonly externo?: { extrator: ExtratorDeDados; politica: PoliticaDeExtracaoExterna },
  ) {}

  private escolherExtrator(ficha: FichaFamilia): ExtratorDeDados {
    if (!this.externo) return this.extrator;
    try {
      return this.externo.politica.permite(ficha) ? this.externo.extrator : this.extrator;
    } catch {
      return this.extrator;
    }
  }

  async executar(entrada: EntradaRegistrarRelato): Promise<ResultadoDoRelato> {
    const curta =
      !!entrada.perguntado &&
      entrada.texto.trim().split(/\s+/).length <= PALAVRAS_DE_UMA_RESPOSTA_CURTA;
    // "dez" ou "12" só têm conteúdo para quem sabe qual foi a pergunta.
    const semNada = curta
      ? !entrada.texto.trim() || entrada.texto.trim().startsWith('[')
      : semConteudo(entrada.texto);
    if (semNada) return vazio();
    const ficha = await this.repositorio.buscarPorId(entrada.fichaId);
    if (!ficha) return vazio();

    // Onde a família mora (#27): regra determinística, só preenche a ficha do WhatsApp sem município.
    const municipio = ficha.municipio ? undefined : municipioCitado(entrada.texto);
    if (municipio && ficha.informarMunicipio(municipio, entrada.origem, this.relogio.agora())) {
      await this.repositorio.salvar(ficha);
    }

    // A linha de crédito é definida com o intermediário: não se extrai da fala.
    const vazios = NOMES_DOS_CAMPOS.filter(
      (n) => n !== 'linhaDeCredito' && ficha.dados.emAberto(n),
    );
    if (vazios.length === 0) return vazio();

    let extraido;
    try {
      const extrator = curta ? this.extrator : this.escolherExtrator(ficha);
      extraido = await extrator.extrair(entrada.texto, vazios, entrada.perguntado);
    } catch {
      return { ...vazio(), extracaoFalhou: true };
    }

    // A extração pode demorar (provedor externo): a ficha é lida de novo para gravar sobre a versão
    // mais nova, sem desfazer uma conferência feita no painel nesse intervalo.
    const atual = (await this.repositorio.buscarPorId(entrada.fichaId)) ?? ficha;
    const vaziosAgora = new Set(NOMES_DOS_CAMPOS.filter((n) => atual.dados.emAberto(n)));
    const naoSabe = new Set(extraido.naoSabe);

    const agora = this.relogio.agora();
    const resultado: ResultadoDoRelato = { ...vazio(), naoSabe: [...naoSabe] };
    for (const s of extraido.sugestoes) {
      // "Não sei" vence qualquer sugestão do mesmo campo.
      if (naoSabe.has(s.campo)) continue;
      // Só campo pedido e ainda vazio: nada de sobrescrever rascunho nem confirmação do agricultor.
      if (!vazios.includes(s.campo) || !vaziosAgora.has(s.campo)) {
        resultado.ignorados.push(s.campo);
        continue;
      }
      const revisar = s.confianca < LIMIAR_DE_CONFIANCA;
      try {
        atual.registrarDado(s.campo, s.valor as never, entrada.origem, agora, {
          precisaRevisao: revisar,
          ...(entrada.origem === 'audio'
            ? {
                evidenciaDeAudio: {
                  transcricao: Cpf.mascararEmTexto(
                    s.trecho && entrada.texto.includes(s.trecho) ? s.trecho : entrada.texto,
                  ),
                  ...(entrada.referenciaDoAudio ? { referencia: entrada.referenciaDoAudio } : {}),
                },
              }
            : {}),
        });
        resultado.registrados.push(s.campo);
        if (revisar) resultado.paraRevisar.push(s.campo);
      } catch (erro) {
        if (!(erro instanceof ErroDeDominio)) throw erro;
        resultado.ignorados.push(s.campo);
      }
    }
    if (resultado.registrados.length > 0) await this.repositorio.salvar(atual);
    return resultado;
  }
}
