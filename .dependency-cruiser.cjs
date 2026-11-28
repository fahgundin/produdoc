/**
 * Regras da arquitetura hexagonal, verificadas no CI (`pnpm arquitetura`).
 * Ver docs/arquitetura/README.md. Mudar estas regras exige ADR em docs/adr/.
 */

const TESTE = '\\.test\\.tsx?$';

module.exports = {
  forbidden: [
    {
      name: 'dominio-puro',
      comment:
        'O domínio não depende de nada: nem de outras camadas, nem de bibliotecas, nem de Node.',
      severity: 'error',
      from: { path: '^packages/dominio/src', pathNot: TESTE },
      to: { pathNot: '^packages/dominio/src' },
    },
    {
      name: 'aplicacao-so-depende-do-dominio',
      comment:
        'Casos de uso conhecem só o domínio e as próprias portas. Nada de Fastify, Zod, banco, HTTP.',
      severity: 'error',
      from: { path: '^packages/aplicacao/src', pathNot: TESTE },
      to: { pathNot: ['^packages/aplicacao/src', '^packages/dominio/src'] },
    },
    {
      name: 'contratos-independentes',
      comment:
        'Contratos não importam domínio nem aplicação: a forma pública não muda por acidente.',
      severity: 'error',
      from: { path: '^packages/contratos' },
      to: {
        path: [
          '^packages/(dominio|aplicacao)',
          '^apps/',
          '^@produdoc/(dominio|aplicacao|api|painel)',
        ],
      },
    },
    {
      name: 'painel-so-fala-por-contrato',
      comment:
        'O painel conversa com a API só pelos contratos; nunca importa domínio, aplicação ou a API.',
      severity: 'error',
      from: { path: '^apps/painel' },
      to: {
        path: ['^packages/(dominio|aplicacao)', '^apps/api', '^@produdoc/(dominio|aplicacao|api)'],
      },
    },
    {
      name: 'debug-so-fala-por-contrato',
      comment: 'O painel de debug (só desenvolvimento) conversa com a API só pelos contratos.',
      severity: 'error',
      from: { path: '^apps/debug' },
      to: {
        path: [
          '^packages/(dominio|aplicacao)',
          '^apps/(api|painel)',
          '^@produdoc/(dominio|aplicacao|api|painel)',
        ],
      },
    },
    {
      name: 'desenvolvimento-nao-vaza',
      comment: 'Código de debug (#32) só é usado pela raiz de composição e pelas rotas de debug.',
      severity: 'error',
      from: {
        path: '^apps/api/src',
        pathNot: [
          '^apps/api/src/composicao\\.ts$',
          '^apps/api/src/servidor\\.ts$',
          '^apps/api/src/desenvolvimento',
          '^apps/api/src/adaptadores/saida/desenvolvimento',
          '^apps/api/src/adaptadores/entrada/http/rotas-debug\\.ts$',
        ],
      },
      to: {
        path: ['^apps/api/src/desenvolvimento', '^apps/api/src/adaptadores/saida/desenvolvimento'],
      },
    },
    {
      name: 'entrada-nao-conhece-saida',
      comment:
        'Adaptadores de entrada não usam adaptadores de saída; quem liga os dois é composicao.ts.',
      severity: 'error',
      from: { path: '^apps/api/src/adaptadores/entrada' },
      to: { path: '^apps/api/src/adaptadores/saida' },
    },
    {
      name: 'dubles-so-em-teste-ou-dev',
      comment: 'Dublês de teste só em testes ou no adaptador de saída em memória (dev).',
      severity: 'error',
      from: {
        path: '^(packages|apps)/[^/]+/src',
        pathNot: [
          '\\.test\\.tsx?$',
          '^packages/aplicacao/src/testes',
          '^apps/api/src/adaptadores/saida/infra\\.ts$',
        ],
      },
      to: { path: '^packages/aplicacao/src/testes' },
    },
    {
      name: 'sem-import-quebrado',
      comment: 'Import que não resolve: pacote não declarado no package.json ou caminho errado.',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
    { name: 'sem-ciclos', severity: 'error', from: {}, to: { circular: true } },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: ['dist', 'coverage'] },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'default'],
      extensions: ['.ts', '.tsx', '.js'],
      mainFields: ['module', 'main'],
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.base.json' },
    combinedDependencies: true,
    preserveSymlinks: false,
  },
};
