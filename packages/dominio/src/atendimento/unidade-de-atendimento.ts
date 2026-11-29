import { falhar, omitir, textoObrigatorio } from '../checklist/validacoes';
import { municipioDeMT, normalizarFala } from '../ficha/municipios-de-mt';

/**
 * Unidade de atendimento (#55): um local (escritório, balcão, posto) onde a família resolve a
 * pendência de um requisito do catálogo (#5), com os municípios que atende, endereço, contato e a
 * fonte de onde a informação saiu. É conteúdo curado: só a unidade **publicada** (verificada por uma
 * pessoa) é indicada. Não é instituição que recebe lead (#27): indicar uma unidade não roteia a ficha.
 */

export const SITUACOES_DA_UNIDADE = ['a-verificar', 'publicada', 'retirada'] as const;
export type SituacaoDaUnidade = (typeof SITUACOES_DA_UNIDADE)[number];

export const TIPOS_DE_CONTATO = ['telefone', 'whatsapp', 'email', 'site'] as const;
export type TipoDeContato = (typeof TIPOS_DE_CONTATO)[number];

export const TAMANHOS_MAXIMOS_DA_UNIDADE = {
  nome: 160,
  texto: 300,
  servicos: 20,
  contatos: 6,
  municipios: 142,
  motivo: 500,
} as const;

/** O que a unidade faz por um requisito do catálogo, ex.: "Emissão do CAF" para `caf`. */
export interface ServicoDaUnidade {
  requisitoId: string;
  descricao: string;
}

export interface ContatoDaUnidade {
  tipo: TipoDeContato;
  valor: string;
}

export interface Coordenadas {
  latitude: number;
  longitude: number;
}

export interface EnderecoDaUnidade {
  /** Rua, número, bairro, referência. */
  logradouro: string;
  /** Município de MT onde fica a unidade (nome oficial). */
  municipio: string;
}

export interface DadosDaUnidade {
  nome: string;
  /** Órgão ou instituição responsável, ex.: "Empaer". */
  instituicao: string;
  servicos: readonly ServicoDaUnidade[];
  /** Municípios de MT que a unidade atende (escritos de qualquer jeito, guardados no nome oficial). */
  municipiosAtendidos: readonly string[];
  endereco: EnderecoDaUnidade;
  contatos: readonly ContatoDaUnidade[];
  /** A unidade atende à distância (telefone, site, WhatsApp). */
  atendimentoRemoto: boolean;
  /** Como agendar, quando se sabe. Ausente = não se sabe (nunca "sem agendamento"). */
  agendamento?: string;
  /** Coordenadas da unidade, quando conferidas na fonte. Sem elas, não se calcula proximidade. */
  coordenadas?: Coordenadas;
  /** Link consultável de onde a informação saiu. Obrigatório. */
  fonte: string;
}

/** De onde a unidade veio: cadastro por uma pessoa ou busca em fonte externa (sempre a verificar). */
export type OrigemDaUnidade =
  | { tipo: 'cadastro'; por: string }
  | { tipo: 'busca-externa'; provedor: string; consultadaEm: Date };

export interface MarcaDeRevisao {
  por: string;
  em: Date;
}

export interface FotoDaUnidade extends DadosDaUnidade {
  id: string;
  situacao: SituacaoDaUnidade;
  origem: OrigemDaUnidade;
  /** Quem conferiu os dados na fonte e publicou, e quando. Só na unidade publicada. */
  verificacao?: MarcaDeRevisao;
  retirada?: MarcaDeRevisao & { motivo: string };
  criadaEm: Date;
  atualizadaEm: Date;
}

const T = TAMANHOS_MAXIMOS_DA_UNIDADE;
const LINK = /^https?:\/\/[^\s/$.?#][^\s]*$/i;

const limitado = (valor: string, maximo: number, campo: string): string =>
  valor.length <= maximo
    ? valor
    : falhar('TEXTO_LONGO_DEMAIS', `${campo} passa de ${maximo} caracteres`);

const texto = (valor: string, codigo: string, mensagem: string, maximo: number = T.texto): string =>
  limitado(textoObrigatorio(valor.replace(/\s+/g, ' '), codigo, mensagem), maximo, mensagem);

const pessoa = (por: string) =>
  textoObrigatorio(por, 'REVISOR_OBRIGATORIO', 'Informe quem cadastrou ou verificou');

const municipio = (nome: string): string =>
  municipioDeMT(nome) ?? falhar('MUNICIPIO_INVALIDO', `Município fora de Mato Grosso: ${nome}`);

const coordenadas = (c: Coordenadas): Coordenadas => {
  const valida =
    Number.isFinite(c.latitude) &&
    Number.isFinite(c.longitude) &&
    Math.abs(c.latitude) <= 90 &&
    Math.abs(c.longitude) <= 180;
  return valida
    ? { latitude: c.latitude, longitude: c.longitude }
    : falhar('COORDENADAS_INVALIDAS', 'Coordenadas inválidas');
};

const contato = (c: ContatoDaUnidade): ContatoDaUnidade => {
  if (!TIPOS_DE_CONTATO.includes(c.tipo)) falhar('CONTATO_INVALIDO', `Contato inválido: ${c.tipo}`);
  return { tipo: c.tipo, valor: texto(c.valor, 'CONTATO_INVALIDO', 'Contato') };
};

function normalizar(d: DadosDaUnidade): DadosDaUnidade {
  const servicos = d.servicos.map((s) => ({
    requisitoId: textoObrigatorio(s.requisitoId, 'REQUISITO_OBRIGATORIO', 'Informe o requisito'),
    descricao: texto(s.descricao, 'SERVICO_OBRIGATORIO', 'Serviço'),
  }));
  if (servicos.length === 0) falhar('SERVICO_OBRIGATORIO', 'Informe ao menos um serviço');
  if (servicos.length > T.servicos) {
    falhar('LISTA_LONGA_DEMAIS', `Serviços: no máximo ${T.servicos}`);
  }
  if (new Set(servicos.map((s) => s.requisitoId)).size !== servicos.length) {
    falhar('SERVICO_REPETIDO', 'Cada requisito aparece uma vez nos serviços');
  }
  const municipios = [...new Set(d.municipiosAtendidos.map(municipio))];
  if (municipios.length === 0) {
    falhar('MUNICIPIOS_OBRIGATORIOS', 'Informe os municípios que a unidade atende');
  }
  if (d.contatos.length > T.contatos) {
    falhar('LISTA_LONGA_DEMAIS', `Contatos: no máximo ${T.contatos}`);
  }
  const link = d.fonte?.trim();
  if (!link) falhar('FONTE_OBRIGATORIA', 'Informe o link da fonte da informação');
  if (!LINK.test(link)) falhar('FONTE_INVALIDA', 'A fonte deve ser um link http:// ou https://');
  const agendamento = d.agendamento?.trim();
  return {
    nome: texto(d.nome, 'NOME_INVALIDO', 'Nome da unidade', T.nome),
    instituicao: texto(d.instituicao, 'INSTITUICAO_OBRIGATORIA', 'Órgão ou instituição', T.nome),
    servicos,
    municipiosAtendidos: municipios.sort((a, b) => a.localeCompare(b, 'pt-BR')),
    endereco: {
      logradouro: texto(d.endereco.logradouro, 'ENDERECO_OBRIGATORIO', 'Endereço'),
      municipio: municipio(d.endereco.municipio),
    },
    contatos: d.contatos.map(contato),
    atendimentoRemoto: d.atendimentoRemoto === true,
    ...(agendamento ? { agendamento: limitado(agendamento, T.texto, 'Agendamento') } : {}),
    ...(d.coordenadas ? { coordenadas: coordenadas(d.coordenadas) } : {}),
    fonte: link,
  };
}

export class UnidadeDeAtendimento {
  private constructor(private f: FotoDaUnidade) {}

  /** Nova unidade, sempre a verificar: só a pessoa que confere a fonte a publica. */
  static criar(id: string, dados: DadosDaUnidade, origem: OrigemDaUnidade, agora: Date) {
    const origemValida: OrigemDaUnidade =
      origem.tipo === 'cadastro'
        ? { tipo: 'cadastro', por: pessoa(origem.por) }
        : {
            tipo: 'busca-externa',
            provedor: textoObrigatorio(origem.provedor, 'PROVEDOR_OBRIGATORIO', 'Informe a fonte'),
            consultadaEm: origem.consultadaEm,
          };
    return new UnidadeDeAtendimento({
      id: textoObrigatorio(id, 'ID_OBRIGATORIO', 'Informe o id'),
      ...normalizar(dados),
      situacao: 'a-verificar',
      origem: origemValida,
      criadaEm: agora,
      atualizadaEm: agora,
    });
  }

  static restaurar(foto: FotoDaUnidade): UnidadeDeAtendimento {
    return new UnidadeDeAtendimento({ ...foto });
  }

  get id(): string {
    return this.f.id;
  }
  get situacao(): SituacaoDaUnidade {
    return this.f.situacao;
  }
  get dados(): DadosDaUnidade {
    const { nome, instituicao, servicos, municipiosAtendidos, endereco, contatos } = this.f;
    return {
      nome,
      instituicao,
      servicos,
      municipiosAtendidos,
      endereco,
      contatos,
      atendimentoRemoto: this.f.atendimentoRemoto,
      ...(this.f.agendamento ? { agendamento: this.f.agendamento } : {}),
      ...(this.f.coordenadas ? { coordenadas: this.f.coordenadas } : {}),
      fonte: this.f.fonte,
    };
  }

  /** O serviço que a unidade presta para o requisito, se presta. */
  servicoPara(requisitoId: string): ServicoDaUnidade | undefined {
    return this.f.servicos.find((s) => s.requisitoId === requisitoId);
  }

  atende(municipioOficial: string): boolean {
    return this.f.municipiosAtendidos.includes(municipioOficial);
  }

  /**
   * Troca os dados. Dado mudado precisa ser conferido de novo: a unidade publicada volta a
   * "a verificar" e sai das indicações até nova publicação. Unidade retirada não muda.
   */
  atualizar(dados: DadosDaUnidade, por: string, agora: Date): void {
    pessoa(por);
    if (this.f.situacao === 'retirada') falhar('UNIDADE_RETIRADA', 'A unidade foi retirada');
    this.f = {
      ...omitir(this.f, 'verificacao'),
      ...normalizar(dados),
      situacao: 'a-verificar',
      atualizadaEm: agora,
    };
  }

  /** A pessoa conferiu os dados na fonte: a unidade passa a ser indicada. */
  publicar(por: string, agora: Date): void {
    const revisor = pessoa(por);
    if (this.f.situacao !== 'a-verificar') {
      falhar('UNIDADE_NAO_ESTA_A_VERIFICAR', 'Só a unidade a verificar pode ser publicada');
    }
    this.f = {
      ...this.f,
      situacao: 'publicada',
      verificacao: { por: revisor, em: agora },
      atualizadaEm: agora,
    };
  }

  /** Tira a unidade das indicações (fechou, mudou, informação errada). O registro fica. */
  retirar(motivo: string, por: string, agora: Date): void {
    const quem = pessoa(por);
    const porque = limitado(
      textoObrigatorio(motivo, 'MOTIVO_OBRIGATORIO', 'Informe o motivo da retirada'),
      T.motivo,
      'Motivo',
    );
    if (this.f.situacao === 'retirada') falhar('UNIDADE_RETIRADA', 'A unidade já foi retirada');
    this.f = {
      ...this.f,
      situacao: 'retirada',
      retirada: { por: quem, em: agora, motivo: porque },
      atualizadaEm: agora,
    };
  }

  /** Mesmo nome e mesmo município de endereço: a busca externa não repete o que já está no catálogo. */
  mesmaQue(dados: Pick<DadosDaUnidade, 'nome' | 'endereco'>): boolean {
    return (
      normalizarFala(this.f.nome) === normalizarFala(dados.nome) &&
      this.f.endereco.municipio === municipioDeMT(dados.endereco.municipio)
    );
  }

  foto(): FotoDaUnidade {
    return { ...this.f };
  }
}

const RAIO_DA_TERRA_KM = 6371;
const rad = (graus: number) => (graus * Math.PI) / 180;

/** Distância em linha reta (haversine), em km. Não é distância por estrada nem tempo de viagem. */
export function distanciaEmLinhaRetaKm(a: Coordenadas, b: Coordenadas): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * RAIO_DA_TERRA_KM * Math.asin(Math.sqrt(h));
}

/** Ponto do município de onde se mede a proximidade (ex.: a sede municipal) e de onde ele veio. */
export interface PontoDeReferencia extends Coordenadas {
  /** Ex.: "sede municipal de Poconé". */
  descricao: string;
  fonte: string;
}

export interface ConsultaDeUnidades {
  requisitoId: string;
  uf: string;
  /** Município da ficha; vazio quando não se sabe. */
  municipio: string;
  /** O município foi confirmado por uma pessoa (dito pelo agricultor ou deduzido não vale). */
  municipioConfirmado: boolean;
  /** Ponto do município para medir a proximidade; ausente, ela não é calculada. */
  referencia?: PontoDeReferencia;
  /** Quantas opções no máximo (padrão 3). */
  limite?: number;
}

export interface DistanciaAproximada {
  km: number;
  /** Sempre em linha reta, nunca por estrada nem tempo de viagem. */
  tipo: 'linha-reta';
  referencia: string;
}

export interface OpcaoDeUnidade {
  unidade: UnidadeDeAtendimento;
  servico: ServicoDaUnidade;
  atendeOMunicipio: boolean;
  /** Ausente quando a unidade não tem coordenadas ou o município não tem referência. */
  distancia?: DistanciaAproximada;
}

export type IndicacaoDeUnidades =
  | { tipo: 'municipio-necessario'; motivo: 'ausente' | 'nao-confirmado' | 'nao-reconhecido' }
  | { tipo: 'sem-unidade' }
  | {
      tipo: 'unidades';
      municipio: string;
      /** Há unidade que presta o serviço e atende o município; senão, são alternativas. */
      haOpcaoLocal: boolean;
      opcoes: OpcaoDeUnidade[];
      /** `parcial`: só parte das opções tem distância; `nao-calculada`: nenhuma tem. */
      proximidade: 'calculada' | 'parcial' | 'nao-calculada';
      referencia?: { descricao: string; fonte: string };
    };

export const LIMITE_PADRAO_DE_OPCOES = 3;

const porNome = (a: OpcaoDeUnidade, b: OpcaoDeUnidade) =>
  a.unidade.dados.nome.localeCompare(b.unidade.dados.nome, 'pt-BR') ||
  (a.unidade.id < b.unidade.id ? -1 : 1);

/** Quem tem distância vem antes, da mais perto para a mais longe; sem distância, por nome. */
const porDistancia = (a: OpcaoDeUnidade, b: OpcaoDeUnidade) => {
  if (a.distancia && b.distancia) return a.distancia.km - b.distancia.km || porNome(a, b);
  if (a.distancia || b.distancia) return a.distancia ? -1 : 1;
  return porNome(a, b);
};

/**
 * Escolhe poucas unidades **publicadas** que prestam o serviço do requisito para o município
 * confirmado da ficha. Primeiro as que atendem o município (a que fica nele antes); sem nenhuma, as
 * outras que prestam o serviço, como alternativas, da mais próxima para a mais longe. A distância é
 * em linha reta até o ponto de referência do município e só aparece quando a unidade tem coordenadas
 * e o município tem referência: nada é inventado. Sem município confirmado, pede esclarecimento.
 */
export function indicarUnidades(
  unidades: readonly UnidadeDeAtendimento[],
  consulta: ConsultaDeUnidades,
): IndicacaoDeUnidades {
  if (!consulta.municipio.trim()) return { tipo: 'municipio-necessario', motivo: 'ausente' };
  if (!consulta.municipioConfirmado) {
    return { tipo: 'municipio-necessario', motivo: 'nao-confirmado' };
  }
  const oficial = consulta.uf.trim().toUpperCase() === 'MT' && municipioDeMT(consulta.municipio);
  if (!oficial) return { tipo: 'municipio-necessario', motivo: 'nao-reconhecido' };

  const ref = consulta.referencia;
  const candidatas = unidades.flatMap((unidade): OpcaoDeUnidade[] => {
    const servico = unidade.situacao === 'publicada' && unidade.servicoPara(consulta.requisitoId);
    if (!servico) return [];
    const coords = unidade.dados.coordenadas;
    return [
      {
        unidade,
        servico,
        atendeOMunicipio: unidade.atende(oficial),
        ...(ref && coords
          ? {
              distancia: {
                km: Math.round(distanciaEmLinhaRetaKm(ref, coords)),
                tipo: 'linha-reta' as const,
                referencia: ref.descricao,
              },
            }
          : {}),
      },
    ];
  });
  if (candidatas.length === 0) return { tipo: 'sem-unidade' };

  const locais = candidatas.filter((c) => c.atendeOMunicipio);
  const ficaNoMunicipio = (c: OpcaoDeUnidade) => c.unidade.dados.endereco.municipio === oficial;
  const ordenadas =
    locais.length > 0
      ? locais.sort(
          (a, b) => Number(ficaNoMunicipio(b)) - Number(ficaNoMunicipio(a)) || porDistancia(a, b),
        )
      : candidatas.sort(porDistancia);
  const opcoes = ordenadas.slice(0, Math.max(1, consulta.limite ?? LIMITE_PADRAO_DE_OPCOES));
  const comDistancia = opcoes.filter((o) => o.distancia).length;
  return {
    tipo: 'unidades',
    municipio: oficial,
    haOpcaoLocal: locais.length > 0,
    opcoes,
    proximidade:
      comDistancia === opcoes.length ? 'calculada' : comDistancia > 0 ? 'parcial' : 'nao-calculada',
    ...(ref ? { referencia: { descricao: ref.descricao, fonte: ref.fonte } } : {}),
  };
}
