import { BookOpenCheck, Inbox, PanelLeftClose, PanelLeftOpen, Users } from 'lucide-react';
import type { ComponentType } from 'react';

export type Vista = 'fichas' | 'leads' | 'catalogo';

const DESTINOS: { id: Vista; rotulo: string; Icone: ComponentType<{ className?: string }> }[] = [
  { id: 'fichas', rotulo: 'Fichas das famílias', Icone: Users },
  { id: 'leads', rotulo: 'Caixa de leads', Icone: Inbox },
  { id: 'catalogo', rotulo: 'Regulamentações e modelos', Icone: BookOpenCheck },
];

interface Props {
  vista: Vista;
  aoIr: (destino: Vista) => void;
  recolhida: boolean;
  aoAlternar: () => void;
}

/**
 * Navegação principal: só os destinos que existem. Recolhida (a partir de 768 px), mostra apenas os
 * ícones; o nome continua disponível a leitores de tela e como dica ao passar o mouse.
 */
export function Navegacao({ vista, aoIr, recolhida, aoAlternar }: Props) {
  const itemBase =
    'w-full items-center gap-3 rounded-md border-0  border-l-[3px] px-3 py-2.5 text-left text-sm font-medium text-white ' +
    'hover:bg-white/10 focus-visible:outline-white';
  return (
    <nav
      aria-label="Navegação principal"
      className="flex flex-row flex-wrap gap-1 p-2 md:h-full md:flex-col md:gap-1 md:p-3"
    >
      {DESTINOS.map(({ id, rotulo, Icone }) => {
        const ativo = vista === id;
        return (
          <button
            key={id}
            type="button"
            title={rotulo}
            aria-current={ativo ? 'page' : undefined}
            onClick={() => aoIr(id)}
            className={`flex ${itemBase} max-md:w-auto max-md:border-b-[3px] max-md:border-l-0 ${
              ativo
                ? 'border-pd-green-light bg-white/10'
                : 'border-transparent bg-transparent max-md:border-transparent'
            } ${recolhida ? 'md:justify-center md:px-0' : ''}`}
          >
            <Icone className="size-5 shrink-0" aria-hidden />
            <span className={recolhida ? 'md:sr-only' : ''}>{rotulo}</span>
          </button>
        );
      })}
      <button
        type="button"
        aria-label={recolhida ? 'Expandir menu' : 'Recolher menu'}
        title={recolhida ? 'Expandir menu' : 'Recolher menu'}
        onClick={aoAlternar}
        className={`${itemBase} mt-auto hidden border-transparent bg-transparent text-white/80 md:flex ${
          recolhida ? 'md:justify-center md:px-0' : ''
        }`}
      >
        {recolhida ? (
          <PanelLeftOpen className="size-5 shrink-0" aria-hidden />
        ) : (
          <PanelLeftClose className="size-5 shrink-0" aria-hidden />
        )}
        <span className={recolhida ? 'md:sr-only' : ''}>
          {recolhida ? 'Expandir menu' : 'Recolher menu'}
        </span>
      </button>
    </nav>
  );
}
