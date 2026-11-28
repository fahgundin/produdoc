import { FichaFamilia, type FotoDaFicha } from '@produdoc/dominio';
import type { FiltroDeFichas, RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import type { Mensageiro } from '../portas/mensageiro';
import type { Transcritor } from '../portas/transcritor';
import type { Relogio } from '../portas/relogio';
import type { GeradorDeId } from '../portas/gerador-de-id';

/**
 * Dublês das portas, para testes de casos de uso e adaptadores.
 * O repositório em memória também serve de implementação de dev (ver apps/api).
 */
export class RepositorioDeFichasEmMemoria implements RepositorioDeFichas {
  private readonly fotos = new Map<string, FotoDaFicha>();

  async salvar(ficha: FichaFamilia): Promise<void> {
    this.fotos.set(ficha.id, copiar(ficha.foto()));
  }

  async buscarPorId(id: string): Promise<FichaFamilia | undefined> {
    const foto = this.fotos.get(id);
    return foto ? FichaFamilia.restaurar(copiar(foto)) : undefined;
  }

  async buscarPorTelefone(telefone: string): Promise<FichaFamilia | undefined> {
    const foto = [...this.fotos.values()].find((f) => f.telefone === telefone);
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
  constructor(private readonly texto = 'texto transcrito') {}
  async transcrever(): Promise<string> {
    return this.texto;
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
function copiar(foto: FotoDaFicha): FotoDaFicha {
  return {
    ...foto,
    documentos: foto.documentos.map((d) => ({ ...d, atualizadoEm: new Date(d.atualizadoEm) })),
    eventos: foto.eventos.map((e) => ({ ...e, em: new Date(e.em) })),
    criadaEm: new Date(foto.criadaEm),
    atualizadaEm: new Date(foto.atualizadaEm),
  };
}
