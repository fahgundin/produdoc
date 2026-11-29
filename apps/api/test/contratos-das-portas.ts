import type {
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
  type FotoDaFicha,
  ModeloDeChecklist,
  OrientacaoDeRegularizacao,
  Requisito,
  UnidadeDeAtendimento,
  Usuario,
  catalogoInicialDeMT,
} from '@produdoc/dominio';
import { beforeEach, describe, expect, it } from 'vitest';

/**
 * Bateria de testes de contrato das portas de persistência.
 * Todo adaptador (memória, PostgreSQL, ...) tem de passar exatamente nesta bateria.
 */
export interface Persistencia {
  fichas: RepositorioDeFichas;
  catalogo: RepositorioDeRequisitos;
  instituicoes: RepositorioDeInstituicoes;
  unidades: RepositorioDeUnidades;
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

/** Ficha com todos os tipos de dado: checklist com histórico, dados cadastrais, etapa, atribuição e eventos. */
const fichaCompleta = () => {
  const f = ficha('completa', '65999990001');
  const { requisitos, modelo } = catalogoInicialDeMT(t0);
  f.montarChecklist(modelo, requisitos, t0);
  f.atualizarDocumento('car', 'irregular', t1, 'CAR suspenso', 'tec-1');
  f.dispensarItem('comprovante-terra', 'Assentamento: o INCRA já atesta', t1, 'tec-1');
  f.alterarItem('caf', { validadeEmDias: 365, orgaoEmissor: null }, t1, 'tec-1');
  f.acrescentarItemAvulso(
    { id: 'avulso-1', nome: 'Declaração do banco', nomeSimples: 'o papel do banco', camada: 2 },
    t1,
    'tec-1',
  );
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
      it('salvarLead só grava se a ficha guardada segue em novo-lead com o mesmo responsável', async () => {
        // Lead da fila geral: sem instituição nem responsável.
        const base = fichaCompleta().foto();
        delete base.instituicaoId;
        delete base.intermediarioId;
        const com = (extra: Partial<FotoDaFicha>) => FichaFamilia.restaurar({ ...base, ...extra });
        const lead = com({ etapa: 'novo-lead' });
        expect(await p.fichas.salvarLead(lead, undefined)).toBe(false);
        expect(await p.fichas.buscarPorId(lead.id)).toBeUndefined();

        await p.fichas.salvar(lead);
        const distribuida = com({
          etapa: 'novo-lead',
          instituicaoId: 'coop-1',
          intermediarioId: 'u1',
        });
        expect(await p.fichas.salvarLead(distribuida, undefined)).toBe(true);
        // Quem leu antes da distribuição não sobrescreve o responsável.
        expect(await p.fichas.salvarLead(lead, undefined)).toBe(false);

        const assumida = com({
          etapa: 'em-conferencia',
          instituicaoId: 'coop-1',
          intermediarioId: 'u1',
        });
        expect(await p.fichas.salvarLead(assumida, 'u1')).toBe(true);
        expect((await p.fichas.listar({ instituicaoId: 'coop-1' })).map((x) => x.etapa)).toEqual([
          'em-conferencia',
        ]);
        // Fora de novo-lead, mais ninguém grava por aqui.
        expect(await p.fichas.salvarLead(distribuida, 'u1')).toBe(false);
        expect((await p.fichas.buscarPorId(lead.id))?.etapa).toBe('em-conferencia');
      });

      it('guarda e devolve a ficha inteira, com datas, dados cadastrais, histórico e eventos', async () => {
        const f = fichaCompleta();
        await p.fichas.salvar(f);
        const lida = await p.fichas.buscarPorId('completa');
        expect(lida?.foto()).toEqual(f.foto());
        expect(lida?.dados.campo('membros')?.valor[0]?.cpf?.valor).toBe('52998224725');
        expect(lida?.eventos.at(-1)?.em).toBeInstanceOf(Date);
      });

      it('guarda o roteamento (#27): município do agricultor, localização, convite, pergunta e motivo', async () => {
        const f = ficha('rota', '65999990077', { municipio: '' });
        f.informarMunicipio('caceres', 'localizacao', t0);
        f.registrarLocalizacao(-16.07, -57.68, t0);
        f.registrarConvite('PD-COOP01', t0);
        f.mudarEtapa('em-validacao', 'sistema', t1);
        f.mudarEtapa('novo-lead', 'sistema', t1);
        f.perguntarInstituicao(['a', 'b'], t1);
        await p.fichas.salvar(f);
        const lida = (await p.fichas.buscarPorId('rota'))!;
        expect(lida.foto()).toEqual(f.foto());
        expect(lida.localizacao?.em).toBeInstanceOf(Date);
        expect(lida.convite?.em).toBeInstanceOf(Date);
        expect((await p.fichas.listar({ municipio: 'Cáceres' })).map((x) => x.id)).toEqual([
          'rota',
        ]);

        lida.rotear({ instituicaoId: 'a' }, 'citacao', t1, 'Escolha do agricultor');
        expect(await p.fichas.salvarLead(lida, undefined)).toBe(true);
        const roteada = (await p.fichas.buscarPorId('rota'))!;
        expect(roteada.instituicaoId).toBe('a');
        expect(roteada.escolhaDeInstituicao).toEqual([]);
        expect(roteada.eventos.at(-1)).toMatchObject({
          tipo: 'ficha-atribuida',
          motivo: 'citacao',
        });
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

      it('o checklist da ficha volta igual: itens, dispensa, alterações e histórico com datas', async () => {
        await p.fichas.salvar(fichaCompleta());
        const lida = await p.fichas.buscarPorId('completa');
        expect(lida?.checklist.itens).toHaveLength(8);
        expect(lida?.checklist.item('comprovante-terra')?.dispensa).toEqual({
          motivo: 'Assentamento: o INCRA já atesta',
          por: 'tec-1',
          em: t1,
        });
        expect(lida?.checklist.item('caf')?.validadeEmDias).toBe(365);
        expect(lida?.checklist.historico.map((e) => e.tipo)).toEqual([
          'modelo-aplicado',
          'situacao-alterada',
          'item-dispensado',
          'item-alterado',
          'item-acrescentado',
        ]);
        expect(lida?.checklist.historico.every((e) => e.em instanceof Date)).toBe(true);
        expect(lida?.proximoPasso()?.id).toBe('car');
      });

      it('as ações de regularização voltam iguais, com datas, conclusão e histórico (#57)', async () => {
        const f = fichaCompleta();
        f.criarAcao(
          {
            id: 'acao-1',
            itemId: 'car',
            descricao: 'Acompanhar o CAR',
            responsavelId: 'tec-1',
            proximoPasso: 'Reunir documentos',
            acompanharEm: '2026-12-10',
            orgao: 'Órgão fictício',
            protocolo: 'P-1',
            dataDoProtocolo: '2026-11-27',
          },
          'tec-1',
          t0,
        );
        f.alterarAcao('acao-1', { acompanharEm: '2026-12-20' }, 'tec-1', t1);
        f.mudarEstadoDaAcao('acao-1', 'concluida', 'tec-1', t1, 'Resposta recebida');
        await p.fichas.salvar(f);
        const lida = await p.fichas.buscarPorId('completa');
        expect(lida?.acoes).toEqual(f.acoes);
        expect(lida?.acoes[0]?.criadaEm).toBeInstanceOf(Date);
        expect(lida?.acoes[0]?.conclusao?.em).toBeInstanceOf(Date);
        // Datas de calendário continuam texto.
        expect(lida?.acoes[0]?.acompanharEm).toBe('2026-12-20');
        expect(lida?.eventos).toEqual(f.eventos);
      });

      it('os impedimentos voltam iguais, com datas, fechamento e histórico (#76)', async () => {
        const f = fichaCompleta();
        f.registrarImpedimento(
          {
            id: 'imp-1',
            tipo: 'garantia-insuficiente-ou-recusada',
            origem: 'retorno-da-instituicao',
            justificativa: 'Retorno fictício da instituição',
            responsavelId: 'tec-1',
            proximoPasso: 'Conversar com a agência',
          },
          'tec-1',
          t0,
        );
        f.alterarImpedimento('imp-1', { proximoPasso: 'Aguardar nova avaliação' }, 'tec-1', t1);
        f.mudarEstadoDoImpedimento(
          'imp-1',
          'resolvido',
          'retorno-da-instituicao',
          'tec-1',
          t1,
          'Nova avaliação registrada',
        );
        await p.fichas.salvar(f);
        const lida = await p.fichas.buscarPorId('completa');
        expect(lida?.impedimentos).toEqual(f.impedimentos);
        expect(lida?.impedimentos[0]?.criadoEm).toBeInstanceOf(Date);
        expect(lida?.impedimentos[0]?.fechamento?.em).toBeInstanceOf(Date);
        expect(lida?.eventos).toEqual(f.eventos);
      });

      it('as avaliações ambientais voltam iguais, com datas, versões e evidências (#85)', async () => {
        const f = fichaCompleta();
        f.registrarAvaliacaoAmbiental(
          { id: 'av-1', imovel: { descricao: 'Sítio fictício', identificador: 'MT-0000' } },
          'tec-1',
          t0,
        );
        f.registrarVerificacaoAmbiental(
          'av-1',
          {
            escopo: 'embargo-ibama',
            origem: 'consulta-automatizada',
            fonte: { nome: 'Base fictícia', situacao: 'disponivel' },
            consultadoEm: t0,
            alcance: 'cpf-do-titular',
            resultado: 'sem-pendencia-identificada',
            limitacao: 'Consulta pelo CPF do titular',
            evidencias: [{ tipo: 'referencia-interna', referencia: 'Protocolo fictício 1' }],
          },
          'tec-1',
          t1,
        );
        await p.fichas.salvar(f);
        const lida = await p.fichas.buscarPorId('completa');
        expect(lida?.avaliacoesAmbientais).toEqual(f.avaliacoesAmbientais);
        expect(lida?.avaliacoesAmbientais[0]?.registros[0]?.consultadoEm).toBeInstanceOf(Date);
        expect(lida?.avaliacoesAmbientais[0]?.registros[0]?.registradoEm).toBeInstanceOf(Date);
      });

      it('guarda o que espera o consentimento, com a data (#120)', async () => {
        const f = ficha('retida', '65999990077');
        f.reterRelato({ tipo: 'audio', conteudo: 'msg-1' }, t1);
        await p.fichas.salvar(f);
        const lida = await p.fichas.buscarPorId('retida');
        expect(lida?.relatosRetidos).toEqual([{ tipo: 'audio', conteudo: 'msg-1', em: t1 }]);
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

    describe('RepositorioDeRequisitos (catálogo)', () => {
      const requisito = (id: string, camada: 1 | 2 | 3 | 4 = 3) =>
        Requisito.criar({
          id,
          nome: `Requisito ${id}`,
          nomeSimples: `o requisito ${id}`,
          descricao: 'Descrição',
          camada,
          orgaoEmissor: 'Cartório',
          linkDeReferencia: 'https://www.gov.br/incra/pt-br',
          validadeEmDias: 90,
          regras: [
            { tiposDePosse: ['arrendada'], areaMinimaHectares: 5, areaMaximaHectares: 50 },
            { ufs: ['MT'], linhasDeCredito: ['pronaf-custeio'] },
          ],
          revisadoPor: 'adm-1',
          agora: t0,
        });

      it('guarda e devolve o requisito inteiro: regras, validade, revisão e datas', async () => {
        const r = requisito('contrato-arrendamento');
        await p.catalogo.salvar(r);
        const lido = await p.catalogo.buscarPorId('contrato-arrendamento');
        expect(lido?.foto()).toEqual(r.foto());
        expect(lido?.revisadoEm).toBeInstanceOf(Date);
        expect(await p.catalogo.buscarPorId('nada')).toBeUndefined();
      });

      it('salvar de novo atualiza (revisão e situação)', async () => {
        const r = requisito('a');
        await p.catalogo.salvar(r);
        r.revisar({ nome: 'Novo nome' }, 'tec-1', t1);
        r.alterarSituacao('inativo', 'adm-1', t1);
        await p.catalogo.salvar(r);
        const lido = await p.catalogo.buscarPorId('a');
        expect([lido?.dados.nome, lido?.situacao, lido?.revisadoPor, lido?.revisadoEm]).toEqual([
          'Novo nome',
          'inativo',
          'adm-1',
          t1,
        ]);
        expect(await p.catalogo.listar()).toHaveLength(1);
      });

      it('devolve cópias: mexer no que foi lido sem salvar não altera o guardado', async () => {
        await p.catalogo.salvar(requisito('a'));
        (await p.catalogo.buscarPorId('a'))?.alterarSituacao('inativo', 'x', t1);
        expect((await p.catalogo.buscarPorId('a'))?.ativo).toBe(true);
      });

      it('lista por id, com filtro de situação e camada', async () => {
        const b = requisito('b', 2);
        b.alterarSituacao('inativo', 'adm-1', t1);
        for (const r of [requisito('c', 3), b, requisito('a', 3)]) await p.catalogo.salvar(r);
        const ids = async (f?: Parameters<RepositorioDeRequisitos['listar']>[0]) =>
          (await p.catalogo.listar(f)).map((r) => r.id);
        expect(await ids()).toEqual(['a', 'b', 'c']);
        expect(await ids({ situacao: 'ativo' })).toEqual(['a', 'c']);
        expect(await ids({ camada: 2 })).toEqual(['b']);
        expect(await ids({ situacao: 'inativo', camada: 3 })).toEqual([]);
      });

      it('buscarPorIds devolve só os que existem, na ordem pedida', async () => {
        for (const id of ['a', 'b', 'c']) await p.catalogo.salvar(requisito(id));
        expect((await p.catalogo.buscarPorIds(['c', 'zzz', 'a'])).map((r) => r.id)).toEqual([
          'c',
          'a',
        ]);
        expect(await p.catalogo.buscarPorIds([])).toEqual([]);
      });

      describe('modelos de checklist', () => {
        const modelo = (id: string, uf = 'MT', linhaDeCredito?: string) =>
          ModeloDeChecklist.criar({
            id,
            nome: `Modelo ${id}`,
            descricao: '',
            uf,
            ...(linhaDeCredito ? { linhaDeCredito } : {}),
            requisitoIds: ['b', 'a'],
            revisadoPor: 'adm-1',
            agora: t0,
          });

        it('guarda e devolve o modelo inteiro, com a ordem dos requisitos', async () => {
          const m = modelo('m1', 'MT', 'pronaf-custeio');
          await p.catalogo.salvarModelo(m);
          const lido = await p.catalogo.buscarModeloPorId('m1');
          expect(lido?.foto()).toEqual(m.foto());
          expect(lido?.dados.requisitoIds).toEqual(['b', 'a']);
          expect(await p.catalogo.buscarModeloPorId('nada')).toBeUndefined();
        });

        it('salvar de novo atualiza; lista por id com filtro de UF e situação', async () => {
          const m1 = modelo('m1');
          const m2 = modelo('m2', 'PA');
          await p.catalogo.salvarModelo(m2);
          await p.catalogo.salvarModelo(m1);
          m1.alterarSituacao('inativo', 'adm-1', t1);
          await p.catalogo.salvarModelo(m1);
          const ids = async (f?: Parameters<RepositorioDeRequisitos['listarModelos']>[0]) =>
            (await p.catalogo.listarModelos(f)).map((m) => m.id);
          expect(await ids()).toEqual(['m1', 'm2']);
          expect(await ids({ uf: 'mt' })).toEqual(['m1']);
          expect(await ids({ situacao: 'ativo' })).toEqual(['m2']);
          expect(await ids({ uf: 'PA', situacao: 'inativo' })).toEqual([]);
        });
      });

      describe('orientações de regularização (#54)', () => {
        const orientacao = (id: string, requisitoId = 'caf') =>
          OrientacaoDeRegularizacao.criar({
            id,
            requisitoId,
            conteudo: {
              uf: 'MT',
              municipios: ['Poconé'],
              regras: [{ tiposDePosse: ['arrendada'], areaMinimaHectares: 1 }],
              finalidade: 'Para quê',
              passos: ['Passo 1', 'Passo 2'],
              documentosNecessarios: ['CPF'],
              atendimento: {
                servico: 'Serviço',
                canais: [{ tipo: 'site', descricao: 'https://www.gov.br/' }],
              },
              fonte: 'https://www.gov.br/',
            },
            por: 'adm-1',
            agora: t0,
          });

        it('guarda e devolve a orientação com todas as versões e datas', async () => {
          const o = orientacao('o1');
          o.publicar(1, 'adm-2', t0);
          o.redigir({ ...o.versoes[0]!.conteudo, finalidade: 'Nova' }, 'adm-1', t1);
          o.publicar(2, 'adm-2', t1);
          o.redigir({ ...o.versoes[0]!.conteudo, passos: ['Outro'] }, 'adm-1', t1);
          await p.catalogo.salvarOrientacao(o);
          const lida = await p.catalogo.buscarOrientacaoPorId('o1');
          expect(lida?.foto()).toEqual(o.foto());
          expect(lida?.versao(1)?.retirada?.em).toBeInstanceOf(Date);
          expect(lida?.versao(2)?.revisao?.em).toEqual(t1);
          expect(lida?.versao(3)?.redigidaEm).toEqual(t1);
          expect(await p.catalogo.buscarOrientacaoPorId('nada')).toBeUndefined();
        });

        it('salvar de novo atualiza sem perder versões; devolve cópias', async () => {
          const o = orientacao('o1');
          await p.catalogo.salvarOrientacao(o);
          o.publicar(1, 'adm-2', t1);
          await p.catalogo.salvarOrientacao(o);
          (await p.catalogo.buscarOrientacaoPorId('o1'))?.retirar('x', 'adm-2', t1);
          const lida = await p.catalogo.buscarOrientacaoPorId('o1');
          expect(lida?.vigente()?.versao).toBe(1);
          expect(lida?.versoes).toHaveLength(1);
          expect(await p.catalogo.listarOrientacoes()).toHaveLength(1);
        });

        it('lista por id, com filtro de requisito', async () => {
          for (const o of [orientacao('c'), orientacao('a', 'car'), orientacao('b')]) {
            await p.catalogo.salvarOrientacao(o);
          }
          const ids = async (f?: Parameters<RepositorioDeRequisitos['listarOrientacoes']>[0]) =>
            (await p.catalogo.listarOrientacoes(f)).map((o) => o.id);
          expect(await ids()).toEqual(['a', 'b', 'c']);
          expect(await ids({ requisitoId: 'caf' })).toEqual(['b', 'c']);
          expect(await ids({ requisitoId: 'nada' })).toEqual([]);
        });
      });
    });

    describe('RepositorioDeInstituicoes (#27)', () => {
      const instituicao = (id: string, codigo: string) =>
        Instituicao.criar(
          id,
          {
            nome: `Instituição ${id}`,
            tipo: 'cooperativa-de-credito',
            municipios: ['Poconé', 'Cáceres'],
            apelidos: ['a cooperativa'],
            intermediarios: [
              { nome: 'Técnica Exemplo', apelidos: ['dona Exemplo'], usuarioId: 'u1' },
            ],
          },
          codigo,
          t0,
        );

      it('guarda, busca por id e pelo código de convite, e atualiza', async () => {
        const i = instituicao('coop-1', 'PD-COOP01');
        await p.instituicoes.salvar(i);
        expect((await p.instituicoes.buscarPorId('coop-1'))?.foto()).toEqual(i.foto());
        expect((await p.instituicoes.buscarPorCodigo('PD-COOP01'))?.id).toBe('coop-1');
        expect(await p.instituicoes.buscarPorCodigo('PD-NADA00')).toBeUndefined();
        expect(await p.instituicoes.buscarPorId('nada')).toBeUndefined();
        i.alterar({ ...i.foto(), nome: 'Novo nome', municipios: ['Sinop'] }, t1);
        await p.instituicoes.salvar(i);
        const lida = await p.instituicoes.buscarPorId('coop-1');
        expect(lida?.nome).toBe('Novo nome');
        expect(lida?.atualizadaEm).toEqual(t1);
        expect(lida?.codigoDeConvite).toBe('PD-COOP01');
      });

      it('lista por id e devolve cópias independentes', async () => {
        await p.instituicoes.salvar(instituicao('b', 'PD-BBBB01'));
        await p.instituicoes.salvar(instituicao('a', 'PD-AAAA01'));
        const todas = await p.instituicoes.listar();
        expect(todas.map((i) => i.id)).toEqual(['a', 'b']);
        todas[0]!.alterar({ ...todas[0]!.foto(), nome: 'Mudou só aqui' }, t1);
        expect((await p.instituicoes.buscarPorId('a'))?.nome).toBe('Instituição a');
      });
    });

    describe('RepositorioDeUnidades (#55)', () => {
      const unidade = (id: string, requisitoId = 'caf') =>
        UnidadeDeAtendimento.criar(
          id,
          {
            nome: `Unidade ${id}`,
            instituicao: 'Órgão de teste',
            servicos: [{ requisitoId, descricao: 'Serviço de teste' }],
            municipiosAtendidos: ['Poconé', 'Cáceres'],
            endereco: { logradouro: 'Rua de teste, 1', municipio: 'Poconé' },
            contatos: [{ tipo: 'telefone', valor: '(65) 0000-0000' }],
            atendimentoRemoto: true,
            agendamento: 'Por telefone',
            coordenadas: { latitude: -16.25, longitude: -56.62 },
            fonte: 'https://www.gov.br/',
          },
          { tipo: 'busca-externa', provedor: 'provedor de teste', consultadaEm: t0 },
          t0,
        );

      it('guarda e devolve a unidade com origem, verificação, retirada e datas', async () => {
        const u = unidade('u1');
        u.publicar('adm-1', t1);
        await p.unidades.salvar(u);
        const lida = await p.unidades.buscarPorId('u1');
        expect(lida?.foto()).toEqual(u.foto());
        expect(lida?.foto().verificacao?.em).toEqual(t1);
        const origem = lida?.foto().origem;
        expect(origem?.tipo === 'busca-externa' && origem.consultadaEm).toEqual(t0);
        u.retirar('Fechou', 'adm-1', t1);
        await p.unidades.salvar(u);
        expect((await p.unidades.buscarPorId('u1'))?.foto().retirada?.em).toEqual(t1);
        expect(await p.unidades.buscarPorId('nada')).toBeUndefined();
      });

      it('lista por id, com filtros de situação e requisito, e devolve cópias', async () => {
        const publicada = unidade('c');
        publicada.publicar('adm-1', t1);
        for (const u of [publicada, unidade('a', 'car'), unidade('b')]) await p.unidades.salvar(u);
        const ids = async (f?: Parameters<RepositorioDeUnidades['listar']>[0]) =>
          (await p.unidades.listar(f)).map((u) => u.id);
        expect(await ids()).toEqual(['a', 'b', 'c']);
        expect(await ids({ requisitoId: 'caf' })).toEqual(['b', 'c']);
        expect(await ids({ situacao: 'publicada' })).toEqual(['c']);
        expect(await ids({ situacao: 'publicada', requisitoId: 'car' })).toEqual([]);
        const [a] = await p.unidades.listar();
        a!.publicar('adm-1', t1);
        expect((await p.unidades.buscarPorId('a'))?.situacao).toBe('a-verificar');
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

      it('lista os usuários de uma instituição por nome, inclusive inativos', async () => {
        const outro = (id: string, nome: string, instituicaoId: string) =>
          Usuario.criar({
            ...usuario().foto(),
            id,
            nome,
            email: `${id}@exemplo.org`,
            instituicaoId,
          });
        const inativo = outro('u2', 'Bruno Exemplo', 'coop-1');
        inativo.desativar();
        for (const u of [usuario(), inativo, outro('u3', 'Ana Exemplo', 'outra')]) {
          await p.usuarios.salvar(u);
        }
        const daCoop = await p.usuarios.listarDaInstituicao('coop-1');
        expect(daCoop.map((u) => [u.id, u.ativo])).toEqual([
          ['u2', false],
          ['u1', true],
        ]);
        expect(await p.usuarios.listarDaInstituicao('nenhuma')).toEqual([]);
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
