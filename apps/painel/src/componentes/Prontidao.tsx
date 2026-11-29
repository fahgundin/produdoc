import type { FichaDetalheDto } from '@produdoc/contratos';

type Contagem = NonNullable<FichaDetalheDto['checklist']['prontidao']>;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

const resumo = (p: Contagem): string => {
  if (p.exigidos === 0) return 'Nenhum item exigido neste checklist.';
  if (p.pronta) {
    return `Documentação completa: ${plural(p.exigidos, 'item exigido conferido', 'itens exigidos conferidos')}.`;
  }
  const faltam = p.exigidos - p.conferidos;
  const detalhe = [
    p.irregulares && plural(p.irregulares, 'irregular', 'irregulares'),
    p.enviados && plural(p.enviados, 'enviado a conferir', 'enviados a conferir'),
    p.pendentes && plural(p.pendentes, 'pendente', 'pendentes'),
  ]
    .filter(Boolean)
    .join(', ');
  return `${faltam === 1 ? 'Falta' : 'Faltam'} ${faltam} de ${p.exigidos} itens: ${detalhe}.`;
};

/** O quanto falta para a documentação ficar pronta. As contagens vêm da API. */
export function Prontidao({ prontidao }: { prontidao: Contagem }) {
  return (
    <p className={prontidao.pronta ? 'prontidao pronta' : 'prontidao'}>
      <strong>Prontidão documental.</strong> {resumo(prontidao)}
    </p>
  );
}
