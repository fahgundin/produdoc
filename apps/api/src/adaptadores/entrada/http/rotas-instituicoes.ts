import {
  mensagemDeConvite,
  type CadastrarInstituicao,
  type ConsultarMinhaInstituicao,
  type ListarInstituicoes,
  type ReencaminharLead,
} from '@produdoc/aplicacao';
import {
  InstituicaoEntradaSchema,
  ReencaminharLeadEntradaSchema,
  type FichaAposAtualizarDocumentoDto,
  type ListaDeInstituicoesDto,
  type MinhaInstituicaoDto,
} from '@produdoc/contratos';
import type { Instituicao } from '@produdoc/dominio';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { paraDetalhe } from './mapeadores';
import { atorDe } from './sessao';

export interface CasosDeUsoDasInstituicoes {
  cadastrarInstituicao: CadastrarInstituicao;
  consultarMinhaInstituicao: ConsultarMinhaInstituicao;
  listarInstituicoes: ListarInstituicoes;
  reencaminharLead: ReencaminharLead;
}

const paraMinha = (i: Instituicao): MinhaInstituicaoDto => {
  const f = i.foto();
  return {
    id: f.id,
    nome: f.nome,
    tipo: f.tipo,
    municipios: f.municipios,
    apelidos: f.apelidos,
    intermediarios: f.intermediarios,
    codigoDeConvite: f.codigoDeConvite,
    mensagemDeConvite: mensagemDeConvite(f.codigoDeConvite),
    atualizadaEm: f.atualizadaEm.toISOString(),
  };
};

const ParamsDoLead = z.object({ id: z.string() });

/** Cadastro das instituições e reencaminhamento do lead (#27). Registrar dentro de `exigirSessao`. */
export function rotasDeInstituicoes(app: FastifyInstance, casos: CasosDeUsoDasInstituicoes) {
  app.get('/instituicoes', async () => {
    const todas = await casos.listarInstituicoes.executar();
    return {
      itens: todas.map((i) => ({
        id: i.id,
        nome: i.nome,
        tipo: i.tipo,
        municipios: [...i.municipios],
      })),
    } satisfies ListaDeInstituicoesDto;
  });

  app.get('/instituicoes/minha', async (req) =>
    paraMinha(await casos.consultarMinhaInstituicao.executar(atorDe(req))),
  );

  app.put('/instituicoes/minha', async (req) => {
    const dados = InstituicaoEntradaSchema.parse(req.body);
    const intermediarios = dados.intermediarios.map(({ usuarioId, ...pessoa }) => ({
      ...pessoa,
      ...(usuarioId !== undefined ? { usuarioId } : {}),
    }));
    return paraMinha(
      await casos.cadastrarInstituicao.executar(atorDe(req), { ...dados, intermediarios }),
    );
  });

  app.post('/leads/:id/reencaminhar', async (req) => {
    const { id } = ParamsDoLead.parse(req.params);
    const { instituicaoId, observacao } = ReencaminharLeadEntradaSchema.parse(req.body);
    const { ficha, avisoNaoEnviado } = await casos.reencaminharLead.executar({
      ator: atorDe(req),
      fichaId: id,
      instituicaoId,
      ...(observacao !== undefined ? { observacao } : {}),
    });
    if (avisoNaoEnviado) req.log.warn('aviso ao agricultor não saiu');
    return { ...paraDetalhe(ficha), avisoNaoEnviado } satisfies FichaAposAtualizarDocumentoDto;
  });
}
