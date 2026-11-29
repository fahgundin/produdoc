import { FormatoDeExportacaoSchema, type FormatoDeExportacaoDto } from '@produdoc/contratos';
import { useEffect, useRef, useState } from 'react';
import { sessaoExpirou, type ArquivoDaFicha } from '../servicos/cliente-api';

interface Props {
  exportar: (formato: FormatoDeExportacaoDto) => Promise<ArquivoDaFicha>;
  /** Para a falha que não é desta tela (sessão vencida). */
  aoFalhar: (erro: unknown) => void;
}

function salvar({ conteudo, nomeDoArquivo }: ArquivoDaFicha) {
  const url = URL.createObjectURL(conteudo);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeDoArquivo;
  document.body.append(link);
  link.click();
  link.remove();
  // O navegador ainda lê o endereço logo depois do clique.
  setTimeout(() => URL.revokeObjectURL(url));
}

/** Baixa a ficha em PDF ou CSV para o cadastro da instituição. */
export function ExportarFicha({ exportar, aoFalhar }: Props) {
  const [preparando, setPreparando] = useState<FormatoDeExportacaoDto>();
  const [erro, setErro] = useState('');
  const naTela = useRef(true);
  useEffect(() => {
    naTela.current = true;
    return () => {
      naTela.current = false;
    };
  }, []);

  const baixar = async (formato: FormatoDeExportacaoDto) => {
    setPreparando(formato);
    setErro('');
    try {
      const arquivo = await exportar(formato);
      // Saiu da ficha (ou da conta) enquanto preparava: o arquivo não é salvo.
      if (naTela.current) salvar(arquivo);
    } catch (e) {
      if (!naTela.current) return;
      if (sessaoExpirou(e)) aoFalhar(e);
      else {
        const motivo = e instanceof Error ? e.message : String(e);
        setErro(`Não foi possível baixar o ${formato.toUpperCase()}: ${motivo}`);
      }
    } finally {
      setPreparando(undefined);
    }
  };

  return (
    <section className="exportacao" aria-labelledby="exportar-ficha">
      <h3 id="exportar-ficha">Exportar a ficha</h3>
      <p>
        Dados da família e da propriedade que o intermediário não conferiu saem como pendentes, sem
        o valor.
      </p>
      <p>
        {FormatoDeExportacaoSchema.options.map((formato) => (
          <button
            key={formato}
            type="button"
            disabled={Boolean(preparando)}
            onClick={() => void baixar(formato)}
          >
            Baixar {formato.toUpperCase()}
          </button>
        ))}
      </p>
      <p aria-live="polite">{preparando && `Preparando o ${preparando.toUpperCase()}…`}</p>
      {erro && <p role="alert">{erro}</p>}
    </section>
  );
}
