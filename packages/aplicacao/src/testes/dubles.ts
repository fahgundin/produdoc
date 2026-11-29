import {
  FichaFamilia,
  Instituicao,
  ModeloDeChecklist,
  OrientacaoDeRegularizacao,
  Requisito,
  Telefone,
  UnidadeDeAtendimento,
  Usuario,
  type FichaParaExportacao,
  type FotoDaUnidade,
  type PontoDeReferencia,
  type FotoDaFicha,
  type FotoDaInstituicao,
  type FotoDoModelo,
  type FotoDaOrientacao,
  type FotoDoRequisito,
  type FotoDoUsuario,
} from '@produdoc/dominio';
import type { Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type {
  ConsentimentoDeConsulta,
  ConsultaDeEmbargos,
  PoliticaDeChecagemDeEmbargo,
  ResultadoDaConsultaDeEmbargos,
  TermoDeEmbargo,
} from '../portas/consulta-de-embargos';
import type {
  CifradorDeSenha,
  RegistroDeAcesso,
  RepositorioDeUsuarios,
  Sessoes,
  TrilhaDeAuditoria,
} from '../portas/acesso';
import type { GeradorDeExportacao } from '../portas/gerador-de-exportacao';
import type { FiltroDeFichas, RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import type {
  FiltroDeModelos,
  FiltroDeOrientacoes,
  FiltroDeRequisitos,
  RepositorioDeRequisitos,
} from '../portas/repositorio-de-requisitos';
import type { Mensageiro } from '../portas/mensageiro';
import type { Transcricao, Transcritor } from '../portas/transcritor';
import type { DescarteDeAudio } from '../portas/descarte-de-audio';
import type {
  RegistroDeTranscricoes,
  TranscricaoRegistrada,
} from '../portas/registro-de-transcricoes';
import type { ExtratorDeDados, ResultadoDaExtracao } from '../portas/extrator-de-dados';
import type { ItemDoRelatorio, NomeDoCampo } from '@produdoc/dominio';
import type {
  EntradaDoValidador,
  PoliticaDeProvedorDeValidacao,
  ResultadoDoValidador,
  ValidadorDeCadastro,
} from '../portas/validador-de-cadastro';
import type { Relogio } from '../portas/relogio';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { RepositorioDeInstituicoes } from '../portas/repositorio-de-instituicoes';
import type { LocalizadorDeMunicipio } from '../portas/localizador-de-municipio';
import type { FiltroDeUnidades, RepositorioDeUnidades } from '../portas/repositorio-de-unidades';
import type { ReferenciaDeMunicipios } from '../portas/referencia-de-municipios';
import type {
  BuscaDeUnidades,
  PedidoDeBuscaDeUnidades,
  UnidadeEncontrada,
} from '../portas/busca-de-unidades';

/**
 * Dublês das portas, para testes de casos de uso e adaptadores.
 * O repositório em memória também serve de implementação de dev (ver apps/api).
 */
export class RepositorioDeFichasEmMemoria implements RepositorioDeFichas {
  private readonly fotos = new Map<string, FotoDaFicha>();

  async salvar(ficha: FichaFamilia): Promise<void> {
    this.fotos.set(ficha.id, copiar(ficha.foto()));
  }

  async salvarLead(
    ficha: FichaFamilia,
    intermediarioAnterior: string | undefined,
  ): Promise<boolean> {
    const atual = this.fotos.get(ficha.id);
    if (atual?.etapa !== 'novo-lead' || atual.intermediarioId !== intermediarioAnterior) {
      return false;
    }
    this.fotos.set(ficha.id, copiar(ficha.foto()));
    return true;
  }

  async buscarPorId(id: string): Promise<FichaFamilia | undefined> {
    const foto = this.fotos.get(id);
    return foto ? FichaFamilia.restaurar(copiar(foto)) : undefined;
  }

  async buscarPorTelefone(telefone: string): Promise<FichaFamilia | undefined> {
    const formas = Telefone.formasDe(telefone);
    const foto = [...this.fotos.values()].find((f) => formas.includes(f.telefone));
    return foto ? FichaFamilia.restaurar(copiar(foto)) : undefined;
  }

  async listar(filtro: FiltroDeFichas = {}): Promise<FichaFamilia[]> {
    return [...this.fotos.values()]
      .filter((f) => !filtro.uf || f.uf === filtro.uf.toUpperCase())
      .filter((f) => !filtro.municipio || f.municipio === filtro.municipio)
      .filter((f) => !filtro.etapa || f.etapa === filtro.etapa)
      .filter((f) => !filtro.instituicaoId || f.instituicaoId === filtro.instituicaoId)
      .map((f) => FichaFamilia.restaurar(copiar(f)));
  }
}

export class MensageiroEspiao implements Mensageiro {
  readonly enviadas: { telefone: string; texto: string }[] = [];
  async enviarTexto(telefone: string, texto: string): Promise<void> {
    this.enviadas.push({ telefone, texto });
  }
}

export class TranscritorFixo implements Transcritor {
  constructor(
    private readonly texto = 'texto transcrito',
    private readonly confianca = 0.9,
  ) {}
  async transcrever(): Promise<Transcricao> {
    return { texto: this.texto, confianca: this.confianca };
  }
}

export class DescarteDeAudioEspiao implements DescarteDeAudio {
  readonly descartados: string[] = [];
  async descartar(referenciaDoAudio: string): Promise<void> {
    this.descartados.push(referenciaDoAudio);
  }
}

export class TranscritorComFalha implements Transcritor {
  async transcrever(): Promise<Transcricao> {
    throw new Error('transcrição indisponível');
  }
}

export class RegistroDeTranscricoesEmMemoria implements RegistroDeTranscricoes {
  private readonly itens: TranscricaoRegistrada[] = [];
  async salvar(transcricao: TranscricaoRegistrada): Promise<void> {
    this.itens.push({ ...transcricao });
  }
  async listarPorFicha(fichaId: string): Promise<TranscricaoRegistrada[]> {
    return this.itens.filter((t) => t.fichaId === fichaId).map((t) => ({ ...t }));
  }
}

/** Devolve sempre o mesmo resultado e guarda o que lhe foi pedido. */
export class ExtratorFixo implements ExtratorDeDados {
  readonly pedidos: { transcricao: string; camposVazios: readonly NomeDoCampo[] }[] = [];
  constructor(private readonly resultado: ResultadoDaExtracao = { sugestoes: [], naoSabe: [] }) {}
  async extrair(
    transcricao: string,
    camposVazios: readonly NomeDoCampo[],
  ): Promise<ResultadoDaExtracao> {
    this.pedidos.push({ transcricao, camposVazios });
    return this.resultado;
  }
}

export class RelogioFixo implements Relogio {
  constructor(public instante = new Date('2026-11-28T12:00:00Z')) {}
  agora(): Date {
    return new Date(this.instante);
  }
}

export class GeradorDeIdSequencial implements GeradorDeId {
  private n = 0;
  novo(): string {
    this.n += 1;
    return `ficha-${this.n}`;
  }
}

/** Cópia defensiva: o repositório em memória não pode compartilhar referências com quem o usa. */
function copiar<T>(valor: T): T {
  if (valor instanceof Date) return new Date(valor) as T;
  if (Array.isArray(valor)) return valor.map(copiar) as T;
  if (valor !== null && typeof valor === 'object') {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, copiar(v)])) as T;
  }
  return valor;
}

/** Ordem por id, byte a byte (igual ao `collate "C"` do PostgreSQL). */
const porId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Catálogo de requisitos e modelos em memória. Também serve de implementação de dev (ver apps/api). */
export class RepositorioDeRequisitosEmMemoria implements RepositorioDeRequisitos {
  private readonly requisitos = new Map<string, FotoDoRequisito>();
  private readonly modelos = new Map<string, FotoDoModelo>();
  private readonly orientacoes = new Map<string, FotoDaOrientacao>();

  async salvar(requisito: Requisito): Promise<void> {
    this.requisitos.set(requisito.id, copiar(requisito.foto()));
  }

  async buscarPorId(id: string): Promise<Requisito | undefined> {
    const foto = this.requisitos.get(id);
    return foto ? Requisito.restaurar(copiar(foto)) : undefined;
  }

  async buscarPorIds(ids: readonly string[]): Promise<Requisito[]> {
    return ids.flatMap((id) => {
      const foto = this.requisitos.get(id);
      return foto ? [Requisito.restaurar(copiar(foto))] : [];
    });
  }

  async listar(filtro: FiltroDeRequisitos = {}): Promise<Requisito[]> {
    return [...this.requisitos.values()]
      .filter((f) => !filtro.situacao || f.situacao === filtro.situacao)
      .filter((f) => !filtro.camada || f.camada === filtro.camada)
      .sort(porId)
      .map((f) => Requisito.restaurar(copiar(f)));
  }

  async salvarModelo(modelo: ModeloDeChecklist): Promise<void> {
    this.modelos.set(modelo.id, copiar(modelo.foto()));
  }

  async buscarModeloPorId(id: string): Promise<ModeloDeChecklist | undefined> {
    const foto = this.modelos.get(id);
    return foto ? ModeloDeChecklist.restaurar(copiar(foto)) : undefined;
  }

  async listarModelos(filtro: FiltroDeModelos = {}): Promise<ModeloDeChecklist[]> {
    return [...this.modelos.values()]
      .filter((f) => !filtro.situacao || f.situacao === filtro.situacao)
      .filter((f) => !filtro.uf || f.uf === filtro.uf.toUpperCase())
      .sort(porId)
      .map((f) => ModeloDeChecklist.restaurar(copiar(f)));
  }

  async salvarOrientacao(orientacao: OrientacaoDeRegularizacao): Promise<void> {
    this.orientacoes.set(orientacao.id, copiar(orientacao.foto()));
  }

  async buscarOrientacaoPorId(id: string): Promise<OrientacaoDeRegularizacao | undefined> {
    const foto = this.orientacoes.get(id);
    return foto ? OrientacaoDeRegularizacao.restaurar(copiar(foto)) : undefined;
  }

  async listarOrientacoes(filtro: FiltroDeOrientacoes = {}): Promise<OrientacaoDeRegularizacao[]> {
    return [...this.orientacoes.values()]
      .filter((f) => !filtro.requisitoId || f.requisitoId === filtro.requisitoId)
      .sort(porId)
      .map((f) => OrientacaoDeRegularizacao.restaurar(copiar(f)));
  }
}

/** Cadastro de instituições em memória (#27). Também serve de implementação de dev (ver apps/api). */
export class RepositorioDeInstituicoesEmMemoria implements RepositorioDeInstituicoes {
  private readonly fotos = new Map<string, FotoDaInstituicao>();

  async salvar(instituicao: Instituicao): Promise<void> {
    this.fotos.set(instituicao.id, copiar(instituicao.foto()));
  }

  async buscarPorId(id: string): Promise<Instituicao | undefined> {
    const foto = this.fotos.get(id);
    return foto ? Instituicao.restaurar(copiar(foto)) : undefined;
  }

  async buscarPorCodigo(codigoDeConvite: string): Promise<Instituicao | undefined> {
    const foto = [...this.fotos.values()].find((f) => f.codigoDeConvite === codigoDeConvite);
    return foto ? Instituicao.restaurar(copiar(foto)) : undefined;
  }

  async listar(): Promise<Instituicao[]> {
    return [...this.fotos.values()].sort(porId).map((f) => Instituicao.restaurar(copiar(f)));
  }
}

/** Catálogo de unidades de atendimento em memória (#55). Também serve de implementação de dev. */
export class RepositorioDeUnidadesEmMemoria implements RepositorioDeUnidades {
  private readonly fotos = new Map<string, FotoDaUnidade>();

  async salvar(unidade: UnidadeDeAtendimento): Promise<void> {
    this.fotos.set(unidade.id, copiar(unidade.foto()));
  }

  async buscarPorId(id: string): Promise<UnidadeDeAtendimento | undefined> {
    const foto = this.fotos.get(id);
    return foto ? UnidadeDeAtendimento.restaurar(copiar(foto)) : undefined;
  }

  async listar(filtro: FiltroDeUnidades = {}): Promise<UnidadeDeAtendimento[]> {
    return [...this.fotos.values()]
      .filter((f) => !filtro.situacao || f.situacao === filtro.situacao)
      .filter(
        (f) => !filtro.requisitoId || f.servicos.some((s) => s.requisitoId === filtro.requisitoId),
      )
      .sort(porId)
      .map((f) => UnidadeDeAtendimento.restaurar(copiar(f)));
  }
}

/** Pontos de referência combinados por município (nome oficial). */
export class ReferenciaDeMunicipiosFixa implements ReferenciaDeMunicipios {
  constructor(private readonly pontos: Record<string, PontoDeReferencia> = {}) {}
  async pontoDe(_uf: string, municipio: string): Promise<PontoDeReferencia | undefined> {
    return this.pontos[municipio];
  }
}

/** Busca externa combinada: devolve as unidades dadas, ou falha, e anota os pedidos. */
export class BuscaDeUnidadesFalsa implements BuscaDeUnidades {
  readonly pedidos: PedidoDeBuscaDeUnidades[] = [];
  readonly provedor: string | undefined;
  /** `provedor` nulo: nenhum provedor adotado. */
  constructor(
    public resultado: UnidadeEncontrada[] | Error = [],
    provedor: string | null = 'provedor de teste',
  ) {
    this.provedor = provedor ?? undefined;
  }
  async buscar(pedido: PedidoDeBuscaDeUnidades): Promise<UnidadeEncontrada[]> {
    this.pedidos.push(pedido);
    if (this.resultado instanceof Error) throw this.resultado;
    return this.resultado;
  }
}

/** Devolve o município combinado para qualquer coordenada e anota as consultas. */
export class LocalizadorFixo implements LocalizadorDeMunicipio {
  readonly consultas: { latitude: number; longitude: number }[] = [];
  constructor(public municipio: string | undefined = undefined) {}
  async municipioEm(latitude: number, longitude: number): Promise<string | undefined> {
    this.consultas.push({ latitude, longitude });
    return this.municipio;
  }
}

export class RepositorioDeUsuariosEmMemoria implements RepositorioDeUsuarios {
  private readonly fotos = new Map<string, FotoDoUsuario>();

  async salvar(usuario: Usuario): Promise<void> {
    this.fotos.set(usuario.id, usuario.foto());
  }

  async buscarPorId(id: string): Promise<Usuario | undefined> {
    const f = this.fotos.get(id);
    return f ? Usuario.restaurar({ ...f }) : undefined;
  }

  async buscarPorEmail(email: string): Promise<Usuario | undefined> {
    const f = [...this.fotos.values()].find((u) => u.email === email);
    return f ? Usuario.restaurar({ ...f }) : undefined;
  }

  async listarDaInstituicao(instituicaoId: string): Promise<Usuario[]> {
    return [...this.fotos.values()]
      .filter((u) => u.instituicaoId === instituicaoId)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      .map((f) => Usuario.restaurar({ ...f }));
  }
}

/** Cifrador previsível para testes. NUNCA usar fora de teste. */
export class CifradorDeSenhaFalso implements CifradorDeSenha {
  async cifrar(senha: string): Promise<string> {
    return `falso:${senha}`;
  }
  async conferir(senha: string, cifrada: string): Promise<boolean> {
    return cifrada === `falso:${senha}`;
  }
}

export class SessoesEmMemoria implements Sessoes {
  private readonly tokens = new Map<string, string>();
  private n = 0;
  async emitir(usuarioId: string) {
    this.n += 1;
    const token = `token-${this.n}`;
    this.tokens.set(token, usuarioId);
    return { token, expiraEm: new Date('2026-12-31T00:00:00Z') };
  }
  async validar(token: string) {
    return this.tokens.get(token);
  }
  revogar(token: string) {
    this.tokens.delete(token);
  }
}

export class TrilhaDeAuditoriaEmMemoria implements TrilhaDeAuditoria {
  readonly registros: RegistroDeAcesso[] = [];
  async registrar(registro: RegistroDeAcesso): Promise<void> {
    this.registros.push({ ...registro });
  }
  async daFicha(fichaId: string): Promise<RegistroDeAcesso[]> {
    return this.registros.filter((r) => r.fichaId === fichaId).map((r) => ({ ...r }));
  }
}

/** Base de embargos fixa para testes: CPF (11 dígitos) → termos ativos. */
export class ConsultaDeEmbargosFixa implements ConsultaDeEmbargos {
  readonly consultas: string[] = [];
  constructor(
    private readonly termosPorCpf: Record<string, TermoDeEmbargo[]> = {},
    private readonly dataDaBase = '2026-11-27',
    private readonly disponivel = true,
  ) {}
  async consultarPorCpf(cpf: string): Promise<ResultadoDaConsultaDeEmbargos> {
    if (!this.disponivel) {
      throw new ErroDeAplicacao('BASE_DE_EMBARGOS_INDISPONIVEL', 'Base de embargos indisponível');
    }
    this.consultas.push(cpf);
    return { dataDaBase: this.dataDaBase, termos: [...(this.termosPorCpf[cpf] ?? [])] };
  }
}

export class ConsentimentoFixo implements ConsentimentoDeConsulta {
  constructor(private readonly fichasComConsentimento: readonly string[] = []) {}
  async registrado(fichaId: string): Promise<boolean> {
    return this.fichasComConsentimento.includes(fichaId);
  }
}

/** Política da checagem de embargo para testes: ligada (padrão) ou desligada; `recusadas` = ids de ficha não permitidos. */
export class PoliticaDeEmbargoFixa implements PoliticaDeChecagemDeEmbargo {
  constructor(
    private readonly ligada = true,
    private readonly recusadas: readonly string[] = [],
  ) {}
  exigirLigada(): void {
    if (!this.ligada) {
      throw new ErroDeAplicacao('CHECAGEM_DE_EMBARGO_DESLIGADA', 'Checagem de embargo desligada');
    }
  }
  exigirPermitida(ficha: FichaFamilia): void {
    if (this.recusadas.includes(ficha.id)) {
      throw new ErroDeAplicacao('CHECAGEM_SO_FICHA_FICTICIA', 'Só ficha fictícia');
    }
  }
}

/** Gerador de teste: guarda o que recebeu e devolve bytes fixos. */
export class GeradorDeExportacaoEspiao implements GeradorDeExportacao {
  readonly recebidas: FichaParaExportacao[] = [];
  async gerar(ficha: FichaParaExportacao): Promise<Uint8Array> {
    this.recebidas.push(ficha);
    return new Uint8Array([1, 2, 3]);
  }
}

/** Atores prontos para testes: duas instituições fictícias. */
export const ATORES = {
  tecnicaDaCooperativa: { usuarioId: 'tec-coop', instituicaoId: 'coop-1', papel: 'intermediario' },
  adminDaCooperativa: {
    usuarioId: 'adm-coop',
    instituicaoId: 'coop-1',
    papel: 'administrador-da-instituicao',
  },
  tecnicoDaEmpaer: { usuarioId: 'tec-empaer', instituicaoId: 'empaer', papel: 'intermediario' },
} as const satisfies Record<string, Ator>;

/** Validador de teste: devolve sempre os mesmos itens (ou falha) e guarda o que lhe foi entregue. */
export class ValidadorFixo implements ValidadorDeCadastro {
  readonly entradas: EntradaDoValidador[] = [];
  constructor(
    private readonly itens: ItemDoRelatorio[] = [],
    private readonly falha?: Error,
  ) {}
  async validar(entrada: EntradaDoValidador): Promise<ResultadoDoValidador> {
    this.entradas.push(entrada);
    if (this.falha) throw this.falha;
    return { identificacao: 'fixo', itens: this.itens };
  }
}

/** Política de teste: libera (ou não) o provedor externo para todas as fichas. */
export class PoliticaDeProvedorFixa implements PoliticaDeProvedorDeValidacao {
  constructor(private readonly permitido = false) {}
  provedorExternoPermitido(): boolean {
    return this.permitido;
  }
}
