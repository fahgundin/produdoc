import { Telefone } from '@produdoc/dominio';

/** Diz se o WhatsApp pode atender e receber mensagens neste número (#66). */
export type NumeroPermitido = (telefone: string) => boolean;

/**
 * `WHATSAPP_NUMEROS_PERMITIDOS`: números separados por vírgula, com ou sem o nono dígito.
 * Com `WHATSAPP_MODO=evolution` a lista é obrigatória: sem ela o chip responderia a qualquer pessoa.
 * No modo console, sem lista não há restrição. Os erros nunca repetem o número.
 */
export function numerosPermitidosDoAmbiente(
  env: Record<string, string | undefined>,
): NumeroPermitido {
  const itens = (env.WHATSAPP_NUMEROS_PERMITIDOS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (itens.length === 0) {
    if (env.WHATSAPP_MODO === 'evolution') {
      throw new Error('WHATSAPP_MODO=evolution exige WHATSAPP_NUMEROS_PERMITIDOS');
    }
    return () => true;
  }
  const permitidos = new Set(
    itens.flatMap((item, i) => {
      try {
        return Telefone.criar(item).formas;
      } catch {
        throw new Error(`WHATSAPP_NUMEROS_PERMITIDOS: item ${i + 1} não é um celular válido`);
      }
    }),
  );
  return (telefone) => Telefone.formasDe(telefone).some((forma) => permitidos.has(forma));
}
