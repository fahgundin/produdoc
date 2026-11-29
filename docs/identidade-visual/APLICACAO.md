# Aplicação do design system nas interfaces (#108)

Referência: [ProduDoc_Design_System_AI.md](ProduDoc_Design_System_AI.md).

- **Tokens:** `apps/painel/src/estilo.css` (blocos 17 e 17.1 do manual, mais os badges da seção 11) e o
  bloco equivalente em `apps/debug/src/estilo.css`. Componentes usam só `var(--pd-*)`.
- **Logo:** o arquivo oficial `logo-produdoc.png` é importado direto desta pasta pelo painel; o Vite o
  copia para `dist/assets/` no build. Não há segunda cópia no repositório.
- **Fonte:** Inter, autohospedada pelo pacote `@fontsource-variable/inter` (sem CDN), com fallback de sistema.
- **Estrutura:** topbar branca com a logo, sidebar verde-escuro com os destinos existentes, conteúdo claro.
  Abaixo de 768 px a sidebar vira uma faixa horizontal.
- **Exceção ao manual:** o contorno de campos usa `#8a968d` em vez de `#dde3dd` (1,3:1), para atingir 3:1
  (WCAG 1.4.11). O foco usa contorno verde-escuro, pois o verde-folha sozinho não contrasta com o branco.
- **Estados:** badges sempre com texto; "(obrigatório)" escrito nos campos `required`/`aria-required` cujo rótulo envolve o controle (pendente: campos do `FormularioChecklist`, com rótulo irmão); selo "pendente" com texto `#7a5100` (o `#a06a00` do manual dá 4,1:1); erros com prefixo "Erro:".
