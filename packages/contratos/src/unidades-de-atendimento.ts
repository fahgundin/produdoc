import { z } from './zod';

/**
 * Contrato das unidades de atendimento (#55): onde a família resolve a pendência de um requisito,
 * com municípios atendidos, endereço, contato, fonte e quem verificou. Os enums duplicam os do
 * domínio de propósito; um teste na API garante a sincronia.
 */
export const SituacaoDaUnidadeSchema = z
  .enum(['a-verificar', 'publicada', 'retirada'])
  .openapi('SituacaoDaUnidade', {
    description: 'Só a unidade publicada (verificada por uma pessoa) é indicada.',
  });

export const TipoDeContatoSchema = z
  .enum(['telefone', 'whatsapp', 'email', 'site'])
  .openapi('TipoDeContato');

const ServicoSchema = z.object({
  requisitoId: z.string().openapi({ example: 'caf' }),
  descricao: z.string().openapi({ example: 'Emissão do CAF' }),
});

const ContatoSchema = z.object({ tipo: TipoDeContatoSchema, valor: z.string() });

const CoordenadasSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

const EnderecoSchema = z.object({
  logradouro: z.string(),
  municipio: z.string().openapi({ description: 'Município de MT onde fica a unidade' }),
});

const fonte = z.string().openapi({
  description: 'Link consultável (http/https) de onde a informação saiu. Obrigatório.',
  example: 'https://www.gov.br/',
});

export const DadosDaUnidadeEntradaSchema = z
  .object({
    nome: z.string(),
    instituicao: z.string().openapi({ description: 'Órgão ou instituição responsável' }),
    servicos: z.array(ServicoSchema).openapi({
      description: 'Ao menos um; cada requisito do catálogo aparece uma vez',
    }),
    municipiosAtendidos: z.array(z.string()).openapi({ description: 'Municípios de MT atendidos' }),
    endereco: EnderecoSchema,
    contatos: z.array(ContatoSchema).optional(),
    atendimentoRemoto: z.boolean().optional(),
    agendamento: z
      .string()
      .optional()
      .openapi({ description: 'Como agendar, quando se sabe. Ausente = não se sabe.' }),
    coordenadas: CoordenadasSchema.optional().openapi({
      description: 'Conferidas na fonte. Sem elas, a proximidade não é calculada.',
    }),
    fonte,
  })
  .openapi('DadosDaUnidadeEntrada');

const pessoaEData = z.object({ por: z.string(), em: z.iso.datetime() });

export const OrigemDaUnidadeSchema = z
  .discriminatedUnion('tipo', [
    z.object({ tipo: z.literal('cadastro'), por: z.string() }),
    z.object({
      tipo: z.literal('busca-externa'),
      provedor: z.string(),
      consultadaEm: z.iso.datetime(),
    }),
  ])
  .openapi('OrigemDaUnidade');

export const UnidadeDeAtendimentoSchema = z
  .object({
    id: z.string(),
    situacao: SituacaoDaUnidadeSchema,
    nome: z.string(),
    instituicao: z.string(),
    servicos: z.array(ServicoSchema).min(1),
    municipiosAtendidos: z.array(z.string()).min(1),
    endereco: EnderecoSchema,
    contatos: z.array(ContatoSchema),
    atendimentoRemoto: z.boolean(),
    agendamento: z.string().nullable().openapi({ description: 'Nulo = não se sabe' }),
    coordenadas: CoordenadasSchema.nullable(),
    fonte,
    origem: OrigemDaUnidadeSchema,
    verificacao: pessoaEData
      .nullable()
      .openapi({ description: 'Quem conferiu na fonte e publicou, e quando' }),
    retirada: pessoaEData.extend({ motivo: z.string() }).nullable(),
    criadaEm: z.iso.datetime(),
    atualizadaEm: z.iso.datetime(),
  })
  .openapi('UnidadeDeAtendimento');

export const ListaDeUnidadesSchema = z
  .object({ itens: z.array(UnidadeDeAtendimentoSchema) })
  .openapi('ListaDeUnidades');

export const FiltroDeUnidadesSchema = z.object({
  situacao: SituacaoDaUnidadeSchema.optional(),
  requisitoId: z.string().optional(),
});

export const RetirarUnidadeEntradaSchema = z
  .object({ motivo: z.string() })
  .openapi('RetirarUnidadeEntrada');

export const BuscaExternaDeUnidadesEntradaSchema = z
  .object({ requisitoId: z.string(), municipio: z.string() })
  .openapi('BuscaExternaDeUnidadesEntrada');

export const ResultadoDaBuscaExternaSchema = z
  .discriminatedUnion('tipo', [
    z.object({ tipo: z.literal('nao-configurada') }),
    z.object({ tipo: z.literal('indisponivel'), provedor: z.string() }),
    z.object({
      tipo: z.literal('concluida'),
      provedor: z.string(),
      consultadaEm: z.iso.datetime(),
      novas: z.array(UnidadeDeAtendimentoSchema).openapi({
        description: 'Gravadas "a verificar": só viram indicação depois de publicadas',
      }),
      repetidas: z.number().int().nonnegative(),
      invalidas: z.number().int().nonnegative(),
    }),
  ])
  .openapi('ResultadoDaBuscaExterna', {
    description:
      'Sem provedor adotado, nada é consultado. Fonte indisponível não muda o catálogo revisado.',
  });

const DistanciaSchema = z
  .object({
    km: z.number().int().nonnegative(),
    tipo: z.literal('linha-reta'),
    referencia: z.string().openapi({ example: 'sede municipal de Poconé' }),
  })
  .openapi('DistanciaAproximada', {
    description:
      'Distância em linha reta até o ponto de referência do município. Não é distância por estrada nem tempo de viagem.',
  });

const OpcaoDeUnidadeSchema = z.object({
  unidadeId: z.string(),
  nome: z.string(),
  instituicao: z.string(),
  servico: z.string(),
  endereco: EnderecoSchema,
  contatos: z.array(ContatoSchema),
  atendimentoRemoto: z.boolean(),
  agendamento: z.string().nullable(),
  fonte,
  verificadaEm: z.iso.datetime(),
  atendeOMunicipio: z.boolean(),
  distancia: DistanciaSchema.nullable().openapi({
    description: 'Nula quando a unidade não tem coordenadas ou o município não tem referência',
  }),
});

export const IndicacaoDeUnidadesSchema = z
  .discriminatedUnion('tipo', [
    z.object({
      tipo: z.literal('municipio-necessario'),
      requisitoId: z.string().nullable(),
      motivo: z.enum(['ausente', 'nao-confirmado', 'nao-reconhecido']),
    }),
    z.object({
      tipo: z.literal('sem-unidade'),
      requisitoId: z.string().nullable().openapi({ description: 'Nulo em item avulso' }),
      encaminhamento: z.literal('humano'),
    }),
    z.object({
      tipo: z.literal('unidades'),
      requisitoId: z.string(),
      municipio: z.string(),
      haOpcaoLocal: z.boolean().openapi({
        description: 'Falso: nenhuma unidade atende o município; as opções são alternativas',
      }),
      proximidade: z.enum(['calculada', 'parcial', 'nao-calculada']),
      referencia: z.object({ descricao: z.string(), fonte }).nullable(),
      opcoes: z.array(OpcaoDeUnidadeSchema).min(1),
    }),
  ])
  .openapi('IndicacaoDeUnidades', {
    description:
      'Poucas unidades publicadas que prestam o serviço do requisito para o município confirmado ' +
      'da ficha. Sem município confirmado, pedir esclarecimento; sem unidade, encaminhar a uma pessoa.',
  });

export type UnidadeDeAtendimentoDto = z.infer<typeof UnidadeDeAtendimentoSchema>;
export type ListaDeUnidadesDto = z.infer<typeof ListaDeUnidadesSchema>;
export type ResultadoDaBuscaExternaDto = z.infer<typeof ResultadoDaBuscaExternaSchema>;
export type IndicacaoDeUnidadesDto = z.infer<typeof IndicacaoDeUnidadesSchema>;
