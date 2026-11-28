import type { RepositorioDeFichas } from '@produdoc/aplicacao';
import { FichaFamilia } from '@produdoc/dominio';

/**
 * Famílias FICTÍCIAS de MT (Baixada Cuiabana e Araguaia) para demonstração.
 * Proibido usar dados reais de pessoas aqui (AGENTS.md, regra de dados pessoais).
 */
export async function carregarDadosFicticios(repo: RepositorioDeFichas, agora = new Date()) {
  const fichas = [
    {
      id: 'demo-1',
      nomeResponsavel: 'Maria das Dores Exemplo',
      telefone: '65999990001',
      cpf: '52998224725',
      municipio: 'Poconé',
      origem: 'whatsapp' as const,
    },
    {
      id: 'demo-2',
      nomeResponsavel: 'José Ficticio da Silva',
      telefone: '65999990002',
      municipio: 'Nossa Senhora do Livramento',
      origem: 'painel' as const,
    },
    {
      id: 'demo-3',
      nomeResponsavel: 'Ana Teste Pereira',
      telefone: '66999990003',
      municipio: 'São Félix do Araguaia',
      origem: 'whatsapp' as const,
    },
  ].map((d) => FichaFamilia.criar({ ...d, uf: 'MT', agora }));

  const [maria, jose, ana] = fichas as [FichaFamilia, FichaFamilia, FichaFamilia];
  for (const tipo of ['cpf', 'identidade', 'comprovante-residencia', 'caf'] as const) {
    maria.atualizarDocumento(tipo, 'conferido', agora);
  }
  maria.atualizarDocumento('comprovante-terra', 'enviado', agora);
  jose.atualizarDocumento('cpf', 'conferido', agora);
  ana.atualizarDocumento('cpf', 'conferido', agora);
  ana.atualizarDocumento('car', 'irregular', agora, 'CAR com notificação pendente de resposta');

  // Dados cadastrais fictícios: parte veio por áudio (rascunho), parte conferida pelo intermediário.
  maria.registrarDado('tipoDePosse', 'propria', 'intermediario', agora);
  maria.registrarDado('areaHectares', 18, 'audio', agora);
  maria.registrarDado('atividades', ['pecuaria-de-leite', 'horticultura'], 'audio', agora);
  maria.registrarDado(
    'membros',
    [
      { nome: 'Maria das Dores Exemplo', parentesco: 'responsavel', cpf: '52998224725', idade: 63 },
      { nome: 'João Exemplo', parentesco: 'conjuge', idade: 66 },
    ],
    'audio',
    agora,
  );
  ana.registrarDado('comunidade', 'Assentamento Exemplo', 'audio', agora);
  ana.registrarDado('tipoDePosse', 'assentamento', 'audio', agora);

  // Acompanhamento: Maria já está com a cooperativa; Ana validada e aguardando quem a atenda.
  maria.mudarEtapa('em-validacao', 'sistema', agora);
  maria.mudarEtapa('novo-lead', 'sistema', agora);
  maria.atribuir(
    { instituicaoId: 'cooperativa-exemplo', intermediarioId: 'tecnico-exemplo' },
    'sistema',
    agora,
  );
  maria.mudarEtapa('em-conferencia', 'tecnico-exemplo', agora, 'Assumi o atendimento');
  jose.atribuir({ instituicaoId: 'empaer-exemplo' }, 'tecnico-exemplo-2', agora);
  ana.mudarEtapa('em-validacao', 'sistema', agora);
  ana.mudarEtapa('novo-lead', 'sistema', agora);

  for (const f of fichas) await repo.salvar(f);
}
