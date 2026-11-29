/**
 * Porta de saída: diz em que município de MT fica uma coordenada mandada pelo WhatsApp (#27).
 * Garante: devolve o nome oficial do município (como em `MUNICIPIOS_DE_MT`) ou `undefined` quando a
 * coordenada não é de MT ou não dá para decidir. Não guarda nem registra a coordenada (dado pessoal).
 * Pode ser aproximado: o adaptador documenta como decide.
 */
export interface LocalizadorDeMunicipio {
  municipioEm(latitude: number, longitude: number): Promise<string | undefined>;
}

/** Sem localizador: a localização fica na ficha, mas o município não é deduzido dela. */
export const SEM_LOCALIZADOR: LocalizadorDeMunicipio = {
  municipioEm: async () => undefined,
};
