/** Remove chaves com `undefined` (exactOptionalPropertyTypes). */
export const semVazios = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as {
    [K in keyof T]: Exclude<T[K], undefined>;
  };
