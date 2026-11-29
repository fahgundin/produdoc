import { ErroDeDominio } from './erro-de-dominio';

/** Como os algarismos são ditos num áudio ("meia" é seis). */
const DIGITOS_FALADOS: Record<string, string> = {
  zero: '0',
  um: '1',
  uma: '1',
  dois: '2',
  duas: '2',
  três: '3',
  tres: '3',
  quatro: '4',
  cinco: '5',
  seis: '6',
  meia: '6',
  sete: '7',
  oito: '8',
  nove: '9',
};
/** Ditas no meio do número, não o interrompem. */
const SEPARADORES_FALADOS = new Set(['ponto', 'traço', 'traco', 'tracinho', 'hífen', 'hifen']);

/** CPF válido (dígitos verificadores conferidos), guardado só com números. */
export class Cpf {
  private constructor(readonly valor: string) {}

  static criar(entrada: string): Cpf {
    const digitos = entrada.replace(/\D/g, '');
    if (!Cpf.valido(digitos)) {
      throw new ErroDeDominio('CPF_INVALIDO', 'CPF inválido');
    }
    return new Cpf(digitos);
  }

  /**
   * Procura um CPF no que a pessoa escreveu ou falou, em algarismos ou um número por vez em palavras.
   * `invalido`: há uma sequência com cara de CPF (9 a 13 algarismos) que não confere.
   * Número dito por extenso ("quinhentos e vinte e nove") não é reconhecido.
   */
  static procurarEmTexto(texto: string): { cpf: Cpf } | { invalido: true } | undefined {
    const sequencias = [''];
    for (const parte of texto
      .normalize('NFC')
      .toLowerCase()
      .match(/\d+|\p{L}+/gu) ?? []) {
      const digitos = /^\d+$/.test(parte) ? parte : DIGITOS_FALADOS[parte];
      if (digitos) sequencias[sequencias.length - 1] += digitos;
      else if (!SEPARADORES_FALADOS.has(parte)) sequencias.push('');
    }
    const valida = sequencias.find((s) => Cpf.valido(s));
    if (valida) return { cpf: new Cpf(valida) };
    return sequencias.some((s) => s.length >= 9 && s.length <= 13) ? { invalido: true } : undefined;
  }

  /** Formato para exibição: 000.000.000-00 */
  formatado(): string {
    return this.valor.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  }

  /** Formato mascarado para telas e logs: ***.456.789-** */
  mascarado(): string {
    return `***.${this.valor.slice(3, 6)}.${this.valor.slice(6, 9)}-**`;
  }

  /**
   * Esconde CPF digitado em texto livre (mensagem do agricultor, resposta do intermediário).
   * Pega qualquer sequência de 11 dígitos, com ou sem pontos, traço ou espaços, sem conferir os
   * dígitos verificadores: um CPF digitado errado também é dado pessoal. Efeito colateral aceito:
   * telefone com DDD (11 dígitos) também fica mascarado.
   */
  static mascararEmTexto(texto: string): string {
    return texto.replace(Cpf.EM_TEXTO, (...g: string[]) => `***.${g[2]}.${g[3]}-**`);
  }

  /**
   * Esconde CPF digitado num campo de identificador (número de protocolo), onde 11 algarismos podem
   * ser legítimos: só mascara o que confere nos dígitos verificadores ou está escrito como CPF
   * (`000.000.000-00`).
   */
  static mascararEmIdentificador(texto: string): string {
    return texto.replace(Cpf.EM_TEXTO, (...g: string[]) =>
      /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(g[0]!) || Cpf.valido(g.slice(1, 5).join(''))
        ? `***.${g[2]}.${g[3]}-**`
        : g[0]!,
    );
  }

  private static get EM_TEXTO(): RegExp {
    return /(?<!\d)(\d{3})[.\s]?(\d{3})[.\s]?(\d{3})[-.\s]?(\d{2})(?!\d)/g;
  }

  private static valido(d: string): boolean {
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    const digito = (base: string, pesoInicial: number) => {
      const soma = [...base].reduce((acc, c, i) => acc + Number(c) * (pesoInicial - i), 0);
      const resto = (soma * 10) % 11;
      return resto === 10 ? 0 : resto;
    };
    return (
      digito(d.slice(0, 9), 10) === Number(d[9]) && digito(d.slice(0, 10), 11) === Number(d[10])
    );
  }
}
