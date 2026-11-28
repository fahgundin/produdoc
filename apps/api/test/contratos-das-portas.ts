import type {
  RepositorioDeFichas,
  RepositorioDeUsuarios,
  TrilhaDeAuditoria,
} from '@produdoc/aplicacao';
import { FichaFamilia, Usuario } from '@produdoc/dominio';
import { beforeEach, describe, expect, it } from 'vitest';

/**
 * Bateria de testes de contrato das portas de persistência.
 * Todo adaptador (memória, PostgreSQL, ...) tem de passar exatamente nesta bateria.
 */
export interface Persistencia {
  fichas: RepositorioDeFichas;
  usuarios: RepositorioDeUsuarios;
  trilha: TrilhaDeAuditoria;
}

const t0 = new Date('2026-11-28T12:00:00.000Z');
const t1 = new Date('2026-11-29T15:30:00.000Z');

const ficha = (id: string, telefone: string, extra: { uf?: string; municipio?: string } = {}) =>
  FichaFamilia.criar({
    id,
    nomeResponsavel: `Família ${id}`,
    telefone,
    cpf: '52998224725',
    municipio: extra.municipio ?? 'Poconé',
    uf: extra.uf ?? 'MT',
    origem: 'whatsapp',
    agora: t0,
  });

/** Ficha com todos os tipos de dado: documentos, dados cadastrais com histórico, etapa, atribuição e eventos. */
const fichaCompleta = () => {
  const f = ficha('completa', '65999990001');
  f.atualizarDocumento('car', 'irregular', t1, 'CAR suspenso');
  f.registrarDado('areaHectares', 10, 'audio', t0);
  f.registrarDado('areaHectares', 12, 'intermediario', t1);
  f.registrarDado(
    'membros',
    [
      {
        nome: 'Ana Exemplo',
        parentesco: 'responsavel',
        cpf: '52998224725',
        dataNascimento: '1961-03-10',
      },
    ],
    'audio',
    t0,
  );
  f.confirmarDado('membros', 'agricultor', t1);
  f.marcarConsentimentoPedido(t0);
  f.registrarConsentimento({ aceito: true, em: t1, versao: 'v1', canal: 'whatsapp' });
  f.mudarEtapa('em-validacao', 'sistema', t1);
  f.mudarEtapa('novo-lead', 'sistema', t1);
  f.atribuir({ instituicaoId: 'coop-1', intermediarioId: 'tec-1' }, 'tec-1', t1, 'Assumi');
  // Linha do tempo (#21): mensagens com id do WhatsApp, transcrição, aviso automático e resposta de uma pessoa.
  f.registrarMensagemRecebida(
    {
      texto: 'meu cpf é 52998224725',
      formato: 'transcricao',
      encaminhada: true,
      idExterno: 'wamid.1',
    },
    t1,
  );
  f.registrarMensagemAutomatica('Vou chamar uma pessoa', t1);
  f.responderAoAgricultor('Bom dia!', 'tec-1', t1);
  f.registrarBoasVindas('tec-1', t1);
  return f;
};

export function contratoDaPersistencia(nome: string, preparar: () => Promise<Persistencia>) {
  describe(`persistência: ${nome}`, () => {
    let p: Persistencia;
    beforeEach(async () => {
      p = await preparar();
    });

    describe('RepositorioDeFichas', () => {
      it('guarda e devolve a ficha inteira, com datas, dados cadastrais, histórico e eventos', async () => {
        const f = fichaCompleta();
        await p.fichas.salvar(f);
        const lida = await p.fichas.buscarPorId('completa');
        expect(lida?.foto()).toEqual(f.foto());
        expect(lida?.dados.campo('membros')?.valor[0]?.cpf?.valor).toBe('52998224725');
        expect(lida?.eventos.at(-1)?.em).toBeInstanceOf(Date);
      });

      it('guarda os eventos da linha do tempo: id da mensagem, CPF mascarado, tipos e quem respondeu', async () => {
        await p.fichas.salvar(fichaCompleta());
        const lida = await p.fichas.buscarPorId('completa');
        expect(lida?.jaRegistrouMensagem('wamid.1')).toBe(true);
        expect(lida?.jaRegistrouMensagem('wamid.2')).toBe(false);
        expect(lida?.aguardandoResposta).toBe(false);
        const tipos = new Set(lida?.eventos.map((e) => e.tipo));
        expect([...tipos]).toEqual(
          expect.arrayContaining([
            'documento-alterado',
            'dado-alterado',
            'mensagem-recebida',
            'mensagem-enviada',
          ]),
        );
        const recebida = lida?.eventos.find((e) => e.tipo === 'mensagem-recebida');
        expect(recebida).toMatchObject({
          texto: 'meu cpf é ***.982.247-**',
          formato: 'transcricao',
        });
      });

      it('salvar de novo atualiza a mesma ficha', async () => {
        const f = ficha('f1', '65999990001');
        await p.fichas.salvar(f);
        f.mudarEtapa('em-validacao', 'sistema', t1);
        await p.fichas.salvar(f);
        expect((await p.fichas.buscarPorId('f1'))?.etapa).toBe('em-validacao');
        expect(await p.fichas.listar()).toHaveLength(1);
      });

      it('busca por telefone e devolve undefined para o que não existe', async () => {
        await p.fichas.salvar(ficha('f1', '65999990001'));
        expect((await p.fichas.buscarPorTelefone('5565999990001'))?.id).toBe('f1');
        expect(await p.fichas.buscarPorTelefone('5565999990999')).toBeUndefined();
        expect(await p.fichas.buscarPorId('nada')).toBeUndefined();
      });

      it('busca o mesmo celular com ou sem o nono dígito', async () => {
        await p.fichas.salvar(ficha('f1', '65999990001'));
        await p.fichas.salvar(ficha('f2', '556599990002'));
        expect((await p.fichas.buscarPorTelefone('556599990001'))?.id).toBe('f1');
        expect((await p.fichas.buscarPorTelefone('5565999990002'))?.id).toBe('f2');
      });

      it('devolve cópias: mexer na ficha lida sem salvar não altera a guardada', async () => {
        await p.fichas.salvar(ficha('f1', '65999990001'));
        const lida = await p.fichas.buscarPorId('f1');
        lida?.mudarEtapa('em-validacao', 'sistema', t1);
        expect((await p.fichas.buscarPorId('f1'))?.etapa).toBe('em-coleta');
      });

      it('filtra por UF (sem diferenciar maiúsculas), município, etapa e instituição', async () => {
        const a = ficha('a', '65999990001');
        const b = ficha('b', '65999990002', { municipio: 'Cáceres' });
        const c = ficha('c', '91999990003', { uf: 'PA', municipio: 'Belém' });
        b.mudarEtapa('em-validacao', 'sistema', t1);
        c.atribuir({ instituicaoId: 'coop-1' }, 'sistema', t1);
        for (const f of [a, b, c]) await p.fichas.salvar(f);

        const ids = async (filtro: Parameters<RepositorioDeFichas['listar']>[0]) =>
          (await p.fichas.listar(filtro)).map((f) => f.id).sort();
        expect(await ids(undefined)).toEqual(['a', 'b', 'c']);
        expect(await ids({ uf: 'mt' })).toEqual(['a', 'b']);
        expect(await ids({ municipio: 'Cáceres' })).toEqual(['b']);
        expect(await ids({ etapa: 'em-coleta' })).toEqual(['a', 'c']);
        expect(await ids({ instituicaoId: 'coop-1' })).toEqual(['c']);
        expect(await ids({ uf: 'MT', etapa: 'em-validacao' })).toEqual(['b']);
      });
    });

    describe('RepositorioDeUsuarios', () => {
      const usuario = () =>
        Usuario.criar({
          id: 'u1',
          nome: 'Técnica Exemplo',
          email: 'tecnica@exemplo.org',
          instituicaoId: 'coop-1',
          papel: 'intermediario',
          senhaCifrada: 'scrypt$sal$hash',
        });

      it('guarda, busca por id e por e-mail, e atualiza', async () => {
        const u = usuario();
        await p.usuarios.salvar(u);
        expect((await p.usuarios.buscarPorId('u1'))?.foto()).toEqual(u.foto());
        expect((await p.usuarios.buscarPorEmail('tecnica@exemplo.org'))?.id).toBe('u1');
        expect(await p.usuarios.buscarPorEmail('outra@exemplo.org')).toBeUndefined();
        u.desativar();
        await p.usuarios.salvar(u);
        expect((await p.usuarios.buscarPorId('u1'))?.ativo).toBe(false);
      });
    });

    describe('TrilhaDeAuditoria', () => {
      it('devolve os registros da ficha, na ordem em que aconteceram', async () => {
        await p.trilha.registrar({ fichaId: 'f1', usuarioId: 'u1', acao: 'visualizou', em: t0 });
        await p.trilha.registrar({ fichaId: 'f2', usuarioId: 'u1', acao: 'alterou', em: t0 });
        await p.trilha.registrar({ fichaId: 'f1', usuarioId: 'u2', acao: 'alterou', em: t1 });
        expect(await p.trilha.daFicha('f1')).toEqual([
          { fichaId: 'f1', usuarioId: 'u1', acao: 'visualizou', em: t0 },
          { fichaId: 'f1', usuarioId: 'u2', acao: 'alterou', em: t1 },
        ]);
        expect(await p.trilha.daFicha('nada')).toEqual([]);
      });
    });
  });
}
