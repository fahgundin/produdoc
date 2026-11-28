import type { SituacaoDeDocumentoDto, TipoDeDocumentoDto } from '@produdoc/contratos';

export const ROTULO_DOCUMENTO: Record<TipoDeDocumentoDto, string> = {
  cpf: 'CPF',
  identidade: 'RG / CNH',
  'comprovante-residencia': 'Comprovante de residência',
  caf: 'CAF',
  'comprovante-terra': 'Comprovante da terra',
  car: 'CAR',
  'consulta-embargo': 'Consulta de embargo (Ibama)',
};

export const ROTULO_SITUACAO: Record<SituacaoDeDocumentoDto, string> = {
  pendente: 'Pendente',
  enviado: 'Enviado, a conferir',
  conferido: 'Conferido',
  irregular: 'Irregular',
};
