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

  for (const f of fichas) await repo.salvar(f);
}
