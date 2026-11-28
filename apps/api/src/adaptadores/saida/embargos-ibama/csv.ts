/**
 * Leitor de CSV em fluxo (o arquivo do Ibama tem ~215 MB): aceita campos entre aspas, delimitador e
 * quebra de linha dentro do campo e aspas duplicadas. A primeira linha é o cabeçalho.
 */
export async function* registrosCsv(
  fonte: AsyncIterable<string | Uint8Array>,
  delimitador = ';',
): AsyncGenerator<Record<string, string>> {
  const decodificador = new TextDecoder('utf-8');
  let cabecalho: string[] | undefined;
  let campo = '';
  let campos: string[] = [];
  let entreAspas = false;
  let aspasPendentes = false; // viu `"` dentro de campo entre aspas: fecha ou é aspas escapada
  let primeiro = true;

  const fecharLinha = (): Record<string, string> | undefined => {
    campos.push(campo);
    campo = '';
    const linha = campos;
    campos = [];
    if (linha.length === 1 && linha[0] === '') return undefined; // linha em branco
    if (!cabecalho) {
      cabecalho = linha;
      return undefined;
    }
    return Object.fromEntries(cabecalho.map((nome, i) => [nome, linha[i] ?? '']));
  };

  const processar = function* (texto: string): Generator<Record<string, string>> {
    for (const c of texto) {
      if (aspasPendentes) {
        aspasPendentes = false;
        if (c === '"') {
          campo += '"';
          continue;
        }
        entreAspas = false; // a aspa anterior fechou o campo; `c` é tratado abaixo
      }
      if (entreAspas) {
        if (c === '"') aspasPendentes = true;
        else campo += c;
      } else if (c === '"' && campo === '') {
        entreAspas = true;
      } else if (c === delimitador) {
        campos.push(campo);
        campo = '';
      } else if (c === '\n') {
        const r = fecharLinha();
        if (r) yield r;
      } else if (c !== '\r') {
        campo += c;
      }
    }
  };

  const texto = (pedaco: string | Uint8Array, fim = false) => {
    let t = typeof pedaco === 'string' ? pedaco : decodificador.decode(pedaco, { stream: !fim });
    if (primeiro && t.length > 0) {
      primeiro = false;
      if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);
    }
    return t;
  };

  for await (const pedaco of fonte) yield* processar(texto(pedaco));
  yield* processar(texto(new Uint8Array(), true));
  if (aspasPendentes) {
    aspasPendentes = false;
    entreAspas = false;
  }
  if (campo !== '' || campos.length > 0) {
    const r = fecharLinha();
    if (r) yield r;
  }
}
