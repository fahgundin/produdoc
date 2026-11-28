import type { FichaDetalheDto, FichaResumoDto } from '@produdoc/contratos';
import { useCallback, useEffect, useState } from 'react';
import { FichaDaFamilia } from './componentes/FichaDaFamilia';
import { FilaDeFichas } from './componentes/FilaDeFichas';
import type { ClienteApi } from './servicos/cliente-api';

export function App({ api }: { api: ClienteApi }) {
  const [fichas, setFichas] = useState<FichaResumoDto[]>([]);
  const [aberta, setAberta] = useState<FichaDetalheDto | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const tratar = (e: unknown) => setErro(e instanceof Error ? e.message : String(e));
  const recarregar = useCallback(() => api.listarFichas().then(setFichas).catch(tratar), [api]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  return (
    <main>
      <h1>Fichas das famílias</h1>
      {erro && <p role="alert">{erro}</p>}
      {aberta ? (
        <FichaDaFamilia
          ficha={aberta}
          aoVoltar={() => {
            setAberta(null);
            void recarregar();
          }}
          aoAtualizar={(tipo, situacao, obs) =>
            api.atualizarDocumento(aberta.id, tipo, situacao, obs).then(setAberta).catch(tratar)
          }
        />
      ) : (
        <FilaDeFichas
          fichas={fichas}
          aoSelecionar={(id) => api.buscarFicha(id).then(setAberta).catch(tratar)}
        />
      )}
    </main>
  );
}
