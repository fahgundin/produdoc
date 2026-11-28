import type {
  FiltroDeFichas,
  RegistroDeAcesso,
  RepositorioDeFichas,
  RepositorioDeUsuarios,
  TrilhaDeAuditoria,
} from '@produdoc/aplicacao';
import { FichaFamilia, Telefone, Usuario, type FotoDaFicha, type Papel } from '@produdoc/dominio';
import type { Pool } from 'pg';

/** Campos de data dentro da foto da ficha (em qualquer nível). Viram `Date` ao ler do JSONB. */
const CAMPOS_DE_DATA = new Set([
  'criadaEm',
  'atualizadaEm',
  'atualizadoEm',
  'em',
  'registradoEm',
  'confirmadoEm',
  'substituidoEm',
  'consentimentoPedidoEm',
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
