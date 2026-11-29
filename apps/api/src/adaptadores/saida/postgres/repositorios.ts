import type {
  FiltroDeFichas,
  FiltroDeModelos,
  FiltroDeOrientacoes,
  FiltroDeRequisitos,
  FiltroDeUnidades,
  RegistroDeAcesso,
  RepositorioDeFichas,
  RepositorioDeInstituicoes,
  RepositorioDeRequisitos,
  RepositorioDeUnidades,
  RepositorioDeUsuarios,
  TrilhaDeAuditoria,
} from '@produdoc/aplicacao';
import {
  FichaFamilia,
  Instituicao,
  ModeloDeChecklist,
  OrientacaoDeRegularizacao,
  Requisito,
  Telefone,
  UnidadeDeAtendimento,
  Usuario,
  type FotoDaFicha,
  type FotoDaUnidade,
  type FotoDaInstituicao,
  type FotoDoModelo,
  type FotoDaOrientacao,
  type FotoDoRequisito,
  type Papel,
} from '@produdoc/dominio';
import type { Pool } from 'pg';

/** Campos de data dentro da foto da ficha (em qualquer nível). Viram `Date` ao ler do JSONB. */
const CAMPOS_DE_DATA = new Set([
  'criadaEm',
  'atualizadaEm',
  'atualizadoEm',
  'em',
  'registradoEm',
  'consultadoEm',
  'confirmadoEm',
  'substituidoEm',
  'consentimentoPedidoEm',
  'botDevolvidoEm',
  'geradoEm',
  'criadoEm',
  'revisadoEm',
  'redigidaEm',
  'consultadaEm',
]);

const reviverDatas = (valor: unknown): unknown => {
  if (Array.isArray(valor)) return valor.map(reviverDatas);
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.entries(valor).map(([k, v]) => [
        k,
        CAMPOS_DE_DATA.has(k) && typeof v === 'string' ? new Date(v) : reviverDatas(v),
      ]),
    );
  }
  return valor;
};

const paraFicha = (documento: unknown) =>
  FichaFamilia.restaurar(reviverDatas(documento) as FotoDaFicha);

export class RepositorioDeFichasPostgres implements RepositorioDeFichas {
  constructor(private readonly pool: Pool) {}

  async salvar(ficha: FichaFamilia): Promise<void> {
    const foto = ficha.foto();
    await this.pool.query(
      `insert into fichas (id, telefone, uf, municipio, etapa, instituicao_id, documento, criada_em, atualizada_em)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       on conflict (id) do update set
         telefone = excluded.telefone, uf = excluded.uf, municipio = excluded.municipio,
         etapa = excluded.etapa, instituicao_id = excluded.instituicao_id,
         documento = excluded.documento, atualizada_em = excluded.atualizada_em`,
      [
        foto.id,
        foto.telefone,
        foto.uf,
        foto.municipio,
        foto.etapa,
        foto.instituicaoId ?? null,
        JSON.stringify(foto),
        foto.criadaEm,
        foto.atualizadaEm,
      ],
    );
  }

  async salvarLead(
    ficha: FichaFamilia,
    intermediarioAnterior: string | undefined,
  ): Promise<boolean> {
    const foto = ficha.foto();
    // A condição vai no próprio update: o banco serializa quem disputa a mesma linha.
    const { rowCount } = await this.pool.query(
      `update fichas set etapa = $2, instituicao_id = $3, documento = $4, atualizada_em = $5
       where id = $1 and etapa = 'novo-lead'
         and documento->>'intermediarioId' is not distinct from $6::text`,
      [
        foto.id,
        foto.etapa,
        foto.instituicaoId ?? null,
        JSON.stringify(foto),
        foto.atualizadaEm,
        intermediarioAnterior ?? null,
      ],
    );
    return rowCount === 1;
  }

  async buscarPorId(id: string): Promise<FichaFamilia | undefined> {
    const { rows } = await this.pool.query('select documento from fichas where id = $1', [id]);
    return rows[0] ? paraFicha(rows[0].documento) : undefined;
  }

  async buscarPorTelefone(telefone: string): Promise<FichaFamilia | undefined> {
    const { rows } = await this.pool.query(
      'select documento from fichas where telefone = any($1) order by criada_em limit 1',
      [Telefone.formasDe(telefone)],
    );
    return rows[0] ? paraFicha(rows[0].documento) : undefined;
  }

  async listar(filtro: FiltroDeFichas = {}): Promise<FichaFamilia[]> {
    const condicoes: string[] = [];
    const valores: unknown[] = [];
    const se = (coluna: string, valor: string | undefined) => {
      if (valor === undefined) return;
      valores.push(valor);
      condicoes.push(`${coluna} = $${valores.length}`);
    };
    se('uf', filtro.uf?.toUpperCase());
    se('municipio', filtro.municipio);
    se('etapa', filtro.etapa);
    se('instituicao_id', filtro.instituicaoId);
    const onde = condicoes.length ? `where ${condicoes.join(' and ')}` : '';
    const { rows } = await this.pool.query(
      `select documento from fichas ${onde} order by criada_em, id`,
      valores,
    );
    return rows.map((r) => paraFicha(r.documento));
  }
}

interface LinhaDeUsuario {
  id: string;
  nome: string;
  email: string;
  instituicao_id: string;
  papel: Papel;
  senha_cifrada: string;
  ativo: boolean;
}

const paraUsuario = (l: LinhaDeUsuario) =>
  Usuario.restaurar({
    id: l.id,
    nome: l.nome,
    email: l.email,
    instituicaoId: l.instituicao_id,
    papel: l.papel,
    senhaCifrada: l.senha_cifrada,
    ativo: l.ativo,
  });

export class RepositorioDeUsuariosPostgres implements RepositorioDeUsuarios {
  constructor(private readonly pool: Pool) {}

  async salvar(usuario: Usuario): Promise<void> {
    const u = usuario.foto();
    await this.pool.query(
      `insert into usuarios (id, nome, email, instituicao_id, papel, senha_cifrada, ativo)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (id) do update set
         nome = excluded.nome, email = excluded.email, instituicao_id = excluded.instituicao_id,
         papel = excluded.papel, senha_cifrada = excluded.senha_cifrada, ativo = excluded.ativo`,
      [u.id, u.nome, u.email, u.instituicaoId, u.papel, u.senhaCifrada, u.ativo],
    );
  }

  async buscarPorId(id: string): Promise<Usuario | undefined> {
    const { rows } = await this.pool.query<LinhaDeUsuario>('select * from usuarios where id = $1', [
      id,
    ]);
    return rows[0] ? paraUsuario(rows[0]) : undefined;
  }

  async buscarPorEmail(email: string): Promise<Usuario | undefined> {
    const { rows } = await this.pool.query<LinhaDeUsuario>(
      'select * from usuarios where email = $1',
      [email],
    );
    return rows[0] ? paraUsuario(rows[0]) : undefined;
  }

  async listarDaInstituicao(instituicaoId: string): Promise<Usuario[]> {
    const { rows } = await this.pool.query<LinhaDeUsuario>(
      'select * from usuarios where instituicao_id = $1 order by nome, id',
      [instituicaoId],
    );
    return rows.map(paraUsuario);
  }
}

export class TrilhaDeAuditoriaPostgres implements TrilhaDeAuditoria {
  constructor(private readonly pool: Pool) {}

  async registrar(r: RegistroDeAcesso): Promise<void> {
    await this.pool.query(
      'insert into acessos_a_fichas (ficha_id, usuario_id, acao, em) values ($1, $2, $3, $4)',
      [r.fichaId, r.usuarioId, r.acao, r.em],
    );
  }

  async daFicha(fichaId: string): Promise<RegistroDeAcesso[]> {
    const { rows } = await this.pool.query<{
      ficha_id: string;
      usuario_id: string;
      acao: RegistroDeAcesso['acao'];
      em: Date;
    }>(
      'select ficha_id, usuario_id, acao, em from acessos_a_fichas where ficha_id = $1 order by id',
      [fichaId],
    );
    return rows.map((l) => ({
      fichaId: l.ficha_id,
      usuarioId: l.usuario_id,
      acao: l.acao,
      em: l.em,
    }));
  }
}

const paraRequisito = (documento: unknown) =>
  Requisito.restaurar(reviverDatas(documento) as FotoDoRequisito);
const paraModelo = (documento: unknown) =>
  ModeloDeChecklist.restaurar(reviverDatas(documento) as FotoDoModelo);
const paraOrientacao = (documento: unknown) =>
  OrientacaoDeRegularizacao.restaurar(reviverDatas(documento) as FotoDaOrientacao);

/** Catálogo de requisitos e modelos: objeto inteiro em JSONB, colunas só para filtrar. */
export class RepositorioDeRequisitosPostgres implements RepositorioDeRequisitos {
  constructor(private readonly pool: Pool) {}

  async salvar(requisito: Requisito): Promise<void> {
    const foto = requisito.foto();
    await this.pool.query(
      `insert into requisitos (id, situacao, camada, documento, criado_em, revisado_em)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (id) do update set
         situacao = excluded.situacao, camada = excluded.camada,
         documento = excluded.documento, revisado_em = excluded.revisado_em`,
      [foto.id, foto.situacao, foto.camada, JSON.stringify(foto), foto.criadoEm, foto.revisadoEm],
    );
  }

  async buscarPorId(id: string): Promise<Requisito | undefined> {
    const { rows } = await this.pool.query('select documento from requisitos where id = $1', [id]);
    return rows[0] ? paraRequisito(rows[0].documento) : undefined;
  }

  async buscarPorIds(ids: readonly string[]): Promise<Requisito[]> {
    const { rows } = await this.pool.query('select documento from requisitos where id = any($1)', [
      [...ids],
    ]);
    const porId = new Map(rows.map((r) => [(r.documento as { id: string }).id, r.documento]));
    return ids.flatMap((id) => (porId.has(id) ? [paraRequisito(porId.get(id))] : []));
  }

  async listar(filtro: FiltroDeRequisitos = {}): Promise<Requisito[]> {
    const condicoes: string[] = [];
    const valores: unknown[] = [];
    const se = (coluna: string, valor: string | number | undefined) => {
      if (valor === undefined) return;
      valores.push(valor);
      condicoes.push(`${coluna} = $${valores.length}`);
    };
    se('situacao', filtro.situacao);
    se('camada', filtro.camada);
    const onde = condicoes.length ? `where ${condicoes.join(' and ')}` : '';
    const { rows } = await this.pool.query(
      `select documento from requisitos ${onde} order by id collate "C"`,
      valores,
    );
    return rows.map((r) => paraRequisito(r.documento));
  }

  async salvarModelo(modelo: ModeloDeChecklist): Promise<void> {
    const foto = modelo.foto();
    await this.pool.query(
      `insert into modelos_de_checklist (id, situacao, uf, documento, criado_em, revisado_em)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (id) do update set
         situacao = excluded.situacao, uf = excluded.uf,
         documento = excluded.documento, revisado_em = excluded.revisado_em`,
      [foto.id, foto.situacao, foto.uf, JSON.stringify(foto), foto.criadoEm, foto.revisadoEm],
    );
  }

  async buscarModeloPorId(id: string): Promise<ModeloDeChecklist | undefined> {
    const { rows } = await this.pool.query(
      'select documento from modelos_de_checklist where id = $1',
      [id],
    );
    return rows[0] ? paraModelo(rows[0].documento) : undefined;
  }

  async listarModelos(filtro: FiltroDeModelos = {}): Promise<ModeloDeChecklist[]> {
    const condicoes: string[] = [];
    const valores: unknown[] = [];
    const se = (coluna: string, valor: string | undefined) => {
      if (valor === undefined) return;
      valores.push(valor);
      condicoes.push(`${coluna} = $${valores.length}`);
    };
    se('situacao', filtro.situacao);
    se('uf', filtro.uf?.toUpperCase());
    const onde = condicoes.length ? `where ${condicoes.join(' and ')}` : '';
    const { rows } = await this.pool.query(
      `select documento from modelos_de_checklist ${onde} order by id collate "C"`,
      valores,
    );
    return rows.map((r) => paraModelo(r.documento));
  }

  async salvarOrientacao(orientacao: OrientacaoDeRegularizacao): Promise<void> {
    const foto = orientacao.foto();
    await this.pool.query(
      `insert into orientacoes_de_regularizacao (id, requisito_id, documento, criado_em, atualizado_em)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do update set
         documento = excluded.documento, atualizado_em = excluded.atualizado_em`,
      [foto.id, foto.requisitoId, JSON.stringify(foto), foto.criadoEm, orientacao.atualizadaEm],
    );
  }

  async buscarOrientacaoPorId(id: string): Promise<OrientacaoDeRegularizacao | undefined> {
    const { rows } = await this.pool.query(
      'select documento from orientacoes_de_regularizacao where id = $1',
      [id],
    );
    return rows[0] ? paraOrientacao(rows[0].documento) : undefined;
  }

  async listarOrientacoes(filtro: FiltroDeOrientacoes = {}): Promise<OrientacaoDeRegularizacao[]> {
    const { rows } = await this.pool.query(
      `select documento from orientacoes_de_regularizacao
       where $1::text is null or requisito_id = $1
       order by id collate "C"`,
      [filtro.requisitoId ?? null],
    );
    return rows.map((r) => paraOrientacao(r.documento));
  }
}

const paraInstituicao = (documento: unknown) =>
  Instituicao.restaurar(reviverDatas(documento) as FotoDaInstituicao);

/** Cadastro das instituições que recebem leads (#27): objeto inteiro em JSONB. */
export class RepositorioDeInstituicoesPostgres implements RepositorioDeInstituicoes {
  constructor(private readonly pool: Pool) {}

  async salvar(instituicao: Instituicao): Promise<void> {
    const foto = instituicao.foto();
    await this.pool.query(
      `insert into instituicoes (id, codigo_de_convite, documento, criada_em, atualizada_em)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do update set
         codigo_de_convite = excluded.codigo_de_convite, documento = excluded.documento,
         atualizada_em = excluded.atualizada_em`,
      [foto.id, foto.codigoDeConvite, JSON.stringify(foto), foto.criadaEm, foto.atualizadaEm],
    );
  }

  async buscarPorId(id: string): Promise<Instituicao | undefined> {
    const { rows } = await this.pool.query('select documento from instituicoes where id = $1', [
      id,
    ]);
    return rows[0] ? paraInstituicao(rows[0].documento) : undefined;
  }

  async buscarPorCodigo(codigoDeConvite: string): Promise<Instituicao | undefined> {
    const { rows } = await this.pool.query(
      'select documento from instituicoes where codigo_de_convite = $1',
      [codigoDeConvite],
    );
    return rows[0] ? paraInstituicao(rows[0].documento) : undefined;
  }

  async listar(): Promise<Instituicao[]> {
    const { rows } = await this.pool.query(
      'select documento from instituicoes order by id collate "C"',
    );
    return rows.map((r) => paraInstituicao(r.documento));
  }
}

const paraUnidade = (documento: unknown) =>
  UnidadeDeAtendimento.restaurar(reviverDatas(documento) as FotoDaUnidade);

/** Unidades de atendimento (#55): objeto inteiro em JSONB, colunas só para filtrar. */
export class RepositorioDeUnidadesPostgres implements RepositorioDeUnidades {
  constructor(private readonly pool: Pool) {}

  async salvar(unidade: UnidadeDeAtendimento): Promise<void> {
    const foto = unidade.foto();
    await this.pool.query(
      `insert into unidades_de_atendimento (id, situacao, documento, criada_em, atualizada_em)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do update set
         situacao = excluded.situacao, documento = excluded.documento,
         atualizada_em = excluded.atualizada_em`,
      [foto.id, foto.situacao, JSON.stringify(foto), foto.criadaEm, foto.atualizadaEm],
    );
  }

  async buscarPorId(id: string): Promise<UnidadeDeAtendimento | undefined> {
    const { rows } = await this.pool.query(
      'select documento from unidades_de_atendimento where id = $1',
      [id],
    );
    return rows[0] ? paraUnidade(rows[0].documento) : undefined;
  }

  async listar(filtro: FiltroDeUnidades = {}): Promise<UnidadeDeAtendimento[]> {
    const { rows } = await this.pool.query(
      `select documento from unidades_de_atendimento
       where ($1::text is null or situacao = $1)
         and ($2::text is null or documento -> 'servicos' @> jsonb_build_array(jsonb_build_object('requisitoId', $2::text)))
       order by id collate "C"`,
      [filtro.situacao ?? null, filtro.requisitoId ?? null],
    );
    return rows.map((r) => paraUnidade(r.documento));
  }
}
