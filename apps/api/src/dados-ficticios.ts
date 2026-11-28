import {
  MontadorDeChecklist,
  type CifradorDeSenha,
  type RepositorioDeFichas,
  type RepositorioDeRequisitos,
  type RepositorioDeUsuarios,
} from '@produdoc/aplicacao';
import { FichaFamilia, Usuario, type Papel } from '@produdoc/dominio';

/**
 * LOGINS DE DEMONSTRAÇÃO — fictícios, só para dev e apresentação (documentados no README).
 * Nunca use estas contas com dados reais. Em produção, desligue com DADOS_FICTICIOS=nao.
 */
export const SENHA_DE_DEMONSTRACAO = 'demo-produdoc';

export const LOGINS_DE_DEMONSTRACAO: {
  id: string;
  nome: string;
  email: string;
  instituicaoId: string;
  papel: Papel;
}[] = [
  {
    id: 'tecnico-exemplo',
    nome: 'Técnica da Cooperativa (demo)',
    email: 'tecnica@cooperativa-exemplo.org',
    instituicaoId: 'cooperativa-exemplo',
    papel: 'intermediario',
  },
  {
    id: 'admin-exemplo',
    nome: 'Gestora da Cooperativa (demo)',
    email: 'gestora@cooperativa-exemplo.org',
    instituicaoId: 'cooperativa-exemplo',
    papel: 'administrador-da-instituicao',
  },
  {
    id: 'tecnico-exemplo-2',
    nome: 'Técnico da Empaer (demo)',
    email: 'tecnico@empaer-exemplo.org',
    instituicaoId: 'empaer-exemplo',
    papel: 'intermediario',
  },
];

export async function carregarLoginsDeDemonstracao(
  usuarios: RepositorioDeUsuarios,
  cifrador: CifradorDeSenha,
) {
  const senhaCifrada = await cifrador.cifrar(SENHA_DE_DEMONSTRACAO);
  for (const login of LOGINS_DE_DEMONSTRACAO) {
    await usuarios.salvar(Usuario.criar({ ...login, senhaCifrada }));
  }
}

/**
 * O QUE É "FICTÍCIO" (definição única; o painel de debug, o mensageiro de desenvolvimento e os cenários
 * só tocam em fichas e telefones que passam por aqui):
 * - fichas de demonstração, com id `demo-*` (carregadas abaixo);
 * - telefones dessas fichas e a faixa 55 65 99999-0900..0999, reservada a produtores simulados.
 */
export const TELEFONES_DAS_FICHAS_DE_DEMONSTRACAO = [
  '5565999990001',
  '5565999990002',
  '5566999990003',
] as const;
export const PREFIXO_DA_FAIXA_SIMULADA = '556599999';
export const FAIXA_SIMULADA = { de: 900, ate: 999 } as const;

/** Telefone da faixa reservada aos produtores simulados (`n` entre 900 e 999). */
export const telefoneSimulado = (n: number) =>
  `${PREFIXO_DA_FAIXA_SIMULADA}${String(n).padStart(4, '0')}`;

const soDigitos = (t: string) => t.replace(/\D/g, '');

/** Recebe o telefone já normalizado (com `55`), como em `Telefone.valor`. */
export function ehTelefoneFicticio(telefone: string): boolean {
  const d = soDigitos(telefone);
  if ((TELEFONES_DAS_FICHAS_DE_DEMONSTRACAO as readonly string[]).includes(d)) return true;
  if (!d.startsWith(PREFIXO_DA_FAIXA_SIMULADA) || d.length !== 13) return false;
  const n = Number(d.slice(PREFIXO_DA_FAIXA_SIMULADA.length));
  return n >= FAIXA_SIMULADA.de && n <= FAIXA_SIMULADA.ate;
}

export const ehFichaFicticia = (f: { id: string; telefone: { valor: string } }): boolean =>
  f.id.startsWith('demo-') || ehTelefoneFicticio(f.telefone.valor);

/**
 * Famílias FICTÍCIAS de MT (Baixada Cuiabana e Araguaia) para demonstração.
 * Proibido usar dados reais de pessoas aqui (AGENTS.md, regra de dados pessoais).
 * O catálogo já deve ter o seed (`CarregarCatalogoInicial`): cada ficha recebe o checklist do modelo de MT.
 */
export async function carregarDadosFicticios(
  repo: RepositorioDeFichas,
  catalogo: RepositorioDeRequisitos,
  agora = new Date(),
) {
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
  // As fichas do WhatsApp já passaram da pergunta do nome.
  maria.informarNome(maria.nomeResponsavel, agora);
  ana.informarNome(ana.nomeResponsavel, agora);
  const montador = new MontadorDeChecklist(catalogo);
  for (const f of fichas) await montador.aplicar(f, agora, 'sistema');
  const prepararDocumento = (
    f: FichaFamilia,
    id: string,
    situacao: Parameters<FichaFamilia['atualizarDocumento']>[1],
    observacao?: string,
  ) => {
    if (f.checklist.item(id)) f.atualizarDocumento(id, situacao, agora, observacao);
  };
  for (const tipo of ['cpf', 'identidade', 'comprovante-residencia', 'caf'] as const) {
    prepararDocumento(maria, tipo, 'conferido');
  }
  prepararDocumento(maria, 'comprovante-terra', 'enviado');
  prepararDocumento(jose, 'cpf', 'conferido');
  prepararDocumento(ana, 'cpf', 'conferido');
  prepararDocumento(ana, 'car', 'irregular', 'CAR com notificação pendente de resposta');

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

  // Conversa fictícia: Ana pediu ajuda e ainda não foi respondida por uma pessoa (fica em destaque).
  ana.registrarMensagemRecebida(
    { texto: 'Não entendi o que é o CAR, socorro', formato: 'transcricao', encaminhada: true },
    agora,
  );
  ana.registrarMensagemAutomatica(
    'Certo. Vou chamar uma pessoa para falar com você por aqui.',
    agora,
  );
  // Já aceitaram o consentimento, para a demonstração seguir direto ao próximo passo.
  for (const f of fichas) {
    f.marcarConsentimentoPedido(agora);
    f.registrarConsentimento({ aceito: true, em: agora, versao: 'demo', canal: 'whatsapp' });
  }

  for (const f of fichas) await repo.salvar(f);
}
