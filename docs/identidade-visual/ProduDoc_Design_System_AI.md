# ProduDoc — Manual de Identidade Visual e Design System para Agentes de IA

> **Versão:** 1.0  
> **Data-base:** 28 de novembro de 2026  
> **Status:** referência visual oficial do produto  
> **Escopo:** interfaces web administrativas, dashboards, CRUDs, cadastros, formulários, consultas, listagens e componentes.  
> **Origem:** adaptação estruturada do documento _ProduDoc — Manual de Identidade Visual_.

## 0. Instruções obrigatórias para agentes de IA

Leia este documento **antes de implementar, redesenhar ou prototipar** qualquer interface do ProduDoc.

### Prioridades

1. **Identidade aprovada:** preservar a marca oficial, sem redesenhar o símbolo ou modificar sua composição.
2. **Consistência:** reutilizar os tokens semânticos e os componentes existentes antes de criar estilos novos.
3. **Usabilidade administrativa:** priorizar clareza, eficiência de tarefas, leitura de dados e feedback de operações.
4. **Acessibilidade:** validar contraste, foco visível, teclado, estados e responsividade.
5. **Alterações controladas:** não reinterpretar as cores nem substituir a identidade por outra tendência estética.

### Invariantes / NÃO FAZER

- Não alterar o ícone oficial: **documento com canto dobrado, casa rural, três faixas curvas de lavoura/caminho e folha inferior**.
- Não trocar as cores do nome: **“Produ” em verde-escuro** e **“Doc” em verde-folha**.
- Não substituir a logo por ícones genéricos de documento, planta ou fazenda.
- Não aplicar sombras pesadas, efeitos 3D ou distorções na marca.
- Não espalhar gradientes por toda a aplicação; gradiente é acento de branding.
- Não usar a cor verde-clara como fundo de texto branco sem verificar contraste.
- Não usar cor como único meio de comunicar estados de campos ou operações.
- Não introduzir novos HEX arbitrários quando existir token adequado.

> **Importante sobre a logo:** o documento define a composição aprovada, mas **não inclui arquivo vetorial oficial**. Agentes devem utilizar o arquivo de logo fornecido no projeto como asset de referência; não tentar recriá-lo com CSS, ícones ou geração de imagem. Os HEX abaixo são a especificação **proposta para a interface**; os valores exatos de produção gráfica devem ser conferidos no arquivo-matriz da marca.

### Critérios de aceite para cada tela gerada

- [ ] Segue os tokens oficiais, sem cores não justificadas.
- [ ] Mantém a mesma identidade de sidebar, topbar, superfícies e tipografia.
- [ ] Possui hierarquia clara: título → filtros/ações → conteúdo → feedback.
- [ ] Apresenta estados de carregamento, vazio, erro e sucesso quando pertinentes.
- [ ] Formulários possuem labels persistentes e mensagens objetivas.
- [ ] Ações destrutivas possuem tratamento de risco/confirmação adequada.
- [ ] Teclado, foco, contraste e layouts móveis foram considerados.
- [ ] Não altera a logo nem o texto oficial da marca.

---

## 1. Essência da marca

**ProduDoc** conecta organização documental, agronegócio, segurança regulatória e simplicidade operacional.

**Atributos:** confiança, clareza, estabilidade, facilidade de uso e modernidade sem exagero tecnológico.

**Personalidade:** limpa, confiável, amigável, institucional sem ser pesada; rural sem estética rústica.

**Diretriz:** um software administrativo profissional e simples, não um site decorativo ou uma interface infantil.

## 2. Logo oficial

### Arquivo oficial e instruções para agentes de IA

A logo oficial do ProduDoc está na mesma pasta deste arquivo Markdown, com o nome exato `logo-produdoc.png`.

- **Arquivo:** `logo-produdoc.png`.
- **Caminho relativo obrigatório:** `./logo-produdoc.png`, resolvido a partir da pasta deste documento Markdown.
- Agentes devem utilizar esse arquivo original ao aplicar a marca nas interfaces.
- Não recriar, redesenhar, substituir ou modificar a marca, nem alterar suas cores, proporções, composição ou elementos.
- Não reconstruir a logo com CSS, ícones, SVG ou geração de imagem.
- Se o arquivo não estiver disponível nesse caminho, solicitar o arquivo oficial; nunca gerar uma marca alternativa.

**Composição aprovada:**

- Documento com canto superior dobrado e linhas representando texto.
- Casa rural integrada ao cenário.
- Três faixas curvas representando caminhos ou lavoura.
- Folha integrada na parte inferior direita.
- Letreiro espesso **ProduDoc**: `Produ` verde-escuro e `Doc` verde-folha.
- Elementos rurais em tons de verde/degradê conforme a referência aprovada.

**Aplicação preferencial:** versão horizontal sobre fundo branco, com área de respiro adequada.

**Proibições:** mudar proporções, composição, cores da marca, aplicar distorção, sombra forte ou efeitos 3D.

## 3. Paleta oficial

### 3.1. Cores centrais

| Token              | Nome                    | HEX       | RGB            | Aplicação                                              |
| ------------------ | ----------------------- | --------- | -------------- | ------------------------------------------------------ |
| `--pd-green-dark`  | Verde Floresta ProduDoc | `#005A1E` | `0, 90, 30`    | Sidebar, títulos, botões primários, cabeçalhos, ícones |
| `--pd-green-light` | Verde Folha ProduDoc    | `#79C81A` | `121, 200, 26` | “Doc”, acentos, destaques e elementos positivos        |

### 3.2. Gradiente oficial

```css
linear-gradient(90deg, #005A1E 0%, #79C81A 100%)
```

**Uso permitido:** banner de login, detalhes específicos de cards, botões especiais e espaços institucionais. **Não** utilizar como fundo predominante de páginas CRUD.

## 4. Escala complementar de verdes

| Nome      | HEX       | Aplicação                                 |
| --------- | --------- | ----------------------------------------- |
| Verde 900 | `#033612` | Hover escuro, sidebar profunda, contraste |
| Verde 800 | `#005A1E` | Principal                                 |
| Verde 700 | `#0E752B` | Hover, ícones e títulos intermediários    |
| Verde 600 | `#2D8E2D` | Gráficos e estados ativos                 |
| Verde 500 | `#4FAA2F` | Destaques e badges                        |
| Verde 400 | `#79C81A` | Verde-folha da marca                      |
| Verde 300 | `#A6DD5E` | Tags e acentos suaves                     |
| Verde 200 | `#D9F0B6` | Fundos leves positivos                    |
| Verde 100 | `#EEF8E3` | Seleção suave e cards especiais           |
| Verde 50  | `#F7FCF2` | Superfícies muito suaves                  |

## 5. Neutros e fundos

| Nome            | HEX       | Aplicação                   |
| --------------- | --------- | --------------------------- |
| Branco          | `#FFFFFF` | Cards, formulários e inputs |
| Fundo claro     | `#F7F9F7` | Fundo geral                 |
| Cinza claro     | `#E6EAE6` | Bordas e divisórias         |
| Cinza médio     | `#B7C0B8` | Decoração discreta          |
| Cinza escuro    | `#5F6B61` | Texto secundário            |
| Texto principal | `#263126` | Conteúdo principal          |

## 6. Cores semânticas

| Estado     | HEX       | Contextos                                          |
| ---------- | --------- | -------------------------------------------------- |
| Sucesso    | `#1E9E52` | Cadastro salvo, operação concluída, aprovado/ativo |
| Aviso      | `#D9A404` | Pendência, atenção, prazo próximo                  |
| Erro       | `#C93C3C` | Exclusão crítica, validação inválida, falha        |
| Informação | `#2D76D2` | Ajuda, orientações, aviso neutro                   |

**Regra:** a semântica prevalece sobre a cor da marca. Erros continuam vermelhos; avisos, amarelos; informações, azuis.

## 7. Estrutura visual da aplicação

| Região                | Especificação                                           |
| --------------------- | ------------------------------------------------------- |
| Fundo geral           | `#F7F9F7`                                               |
| Cards/formulários     | `#FFFFFF`, borda `#E6EAE6`, sombra leve                 |
| Sidebar               | `#005A1E`, texto branco                                 |
| Item ativo da sidebar | `rgba(255,255,255,.10)` e/ou detalhe `#79C81A`          |
| Topbar                | Preferencialmente branca; alternativa verde muito claro |
| Destaques             | Verde somente onde agrega significado                   |

**Layout CRUD:** navegação consistente, títulos claros, área de filtros, ação primária evidente, conteúdo principal legível.

## 8. Botões e ações

| Tipo       | Padrão                                | Hover / ativo                          | Uso                                        |
| ---------- | ------------------------------------- | -------------------------------------- | ------------------------------------------ |
| Primário   | `#005A1E` + texto branco              | Hover `#033612`; active `#022A0F`      | Salvar, confirmar, filtrar, avançar        |
| Secundário | `#79C81A` + texto verde-escuro        | Hover `#68B115`                        | Ações positivas complementares             |
| Outline    | Fundo branco, borda e texto `#005A1E` | Fundo `#EEF8E3`                        | Cancelar, voltar, editar                   |
| Perigo     | Fundo `#C93C3C` + texto branco        | Definir hover acessível ao implementar | Excluir, remover, cancelar permanentemente |

**Acessibilidade:** evitar branco em `#79C81A` sem verificação de contraste; preferir verde-escuro.

## 9. Inputs e formulários

| Estado       | Estilo                                                |
| ------------ | ----------------------------------------------------- |
| Padrão       | Fundo `#FFFFFF`; borda `#DDE3DD`; texto `#263126`     |
| Placeholder  | `#8A968D`                                             |
| Foco         | Borda `#79C81A`; anel `rgba(121,200,26,.20)`          |
| Erro         | Borda `#C93C3C`; mensagem descritiva próxima ao campo |
| Desabilitado | Fundo `#F0F3F0`; texto `#96A096`                      |

**Regras operacionais:**

- Labels devem permanecer visíveis; placeholder não substitui label.
- Marcar campos obrigatórios quando aplicável.
- Agrupar campos por assunto.
- Exibir mensagens objetivas e contextualizadas de validação.
- Manter ações primárias e secundárias visualmente distintas.

## 10. Tabelas e consultas

| Elemento         | Estilo                                              |
| ---------------- | --------------------------------------------------- |
| Cabeçalho        | Fundo `#F1F6EF`, texto `#005A1E`, divisor `#DCE5DA` |
| Linhas           | Fundo branco; divisor `#EEF1EE`                     |
| Hover            | `#F8FCF5`                                           |
| Texto principal  | `#263126`                                           |
| Texto secundário | `#5F6B61`                                           |
| Editar           | `#005A1E`                                           |
| Visualizar       | `#2D76D2`                                           |
| Excluir          | `#C93C3C`                                           |

**Padrão de listagem:** filtros superiores → tabela de dados → paginação/totalização. Ações por linha devem ter rótulos acessíveis; exclusão requer confirmação apropriada.

## 11. Badges e status

| Status         | Fundo     | Texto     |
| -------------- | --------- | --------- |
| Ativo          | `#DFF3D1` | `#1E6E2F` |
| Inativo        | `#ECEFEC` | `#5F6B61` |
| Pendente       | `#FFF2CC` | `#A06A00` |
| Rejeitado/Erro | `#FADDDD` | `#A92D2D` |
| Em análise     | `#DCEBFF` | `#2D5EAA` |

**Regra:** sempre incluir texto de status; a cor isolada não comunica significado suficiente.

## 12. Tipografia

**Fonte principal:** `Inter`, preferencialmente para interfaces, tabelas e formulários.  
**Alternativa:** `Manrope` para uma identidade um pouco mais expressiva.

| Elemento         | Tamanho   | Peso/cor                    |
| ---------------- | --------- | --------------------------- |
| Título de página | `28px`    | Semibold ou Bold, `#005A1E` |
| Subtítulo        | `20px`    | Semibold, `#263126`         |
| Título de card   | `18px`    | Semibold                    |
| Texto padrão     | `14–16px` | Regular, `#263126`          |
| Label            | `14px`    | Medium                      |
| Texto auxiliar   | `12–13px` | Regular, `#5F6B61`          |

**Nota:** preserve tamanho de leitura confortável e hierarquia coerente. As escolhas acima são a base visual, não impedem ajustes responsivos justificados.

## 13. Linguagem de interface

- Usar espaço em branco e hierarquia clara.
- Evitar excesso de caixas verdes e áreas coloridas.
- Utilizar ícones lineares consistentes e discretos.
- Aplicar cantos suavemente arredondados e sombras leves.
- Dar prioridade a dados, tarefas e fluxos administrativos.
- Evitar aparência infantil, rústica ou excessivamente tecnológica.

## 14. Ícones e ilustrações

**Ícones:** outline ou duotone discreto, traço uniforme e significado inequívoco.

**Ilustrações (quando necessárias):** documentos, campo, regularização, dados e produtividade; composição simples e com cores da marca. Evitar decoração gratuita.

## 15. Templates de páginas

### 15.1. Login

- Fundo branco ou cinza claro.
- Logo oficial em evidência.
- Gradiente apenas como destaque visual.
- Botão principal de acesso em verde-escuro.

### 15.2. Dashboard

- Sidebar verde-escuro.
- Cards brancos e números-chave destacados com moderação.
- Tipografia clara, gráficos legíveis e cores semânticas coerentes.

### 15.3. Cadastro / edição

- Campos agrupados por assunto.
- Labels persistentes e feedback contextual.
- Botões bem diferenciados entre salvar, cancelar e ações destrutivas.

### 15.4. Consulta / listagem

- Filtros em card superior.
- Tabela central limpa, ações organizadas e status padronizados.
- Paginação e totalização compreensíveis.

## 16. Distribuição orientativa das cores

| Participação visual aproximada | Categoria                     |
| ------------------------------ | ----------------------------- |
| 60%                            | Superfícies brancas e neutras |
| 25%                            | Cinzas e textos               |
| 10%                            | Verde-escuro                  |
| 5%                             | Verde-claro e acentos         |

**Não é uma regra matemática por tela.** É uma referência para impedir interfaces excessivamente coloridas.

## 17. Tokens CSS oficiais do manual

Copiar ou mapear para os tokens equivalentes da stack utilizada:

```css
:root {
  --pd-green-dark: #005a1e;
  --pd-green-dark-hover: #033612;
  --pd-green-medium: #2d8e2d;
  --pd-green-light: #79c81a;
  --pd-green-soft: #eef8e3;

  --pd-bg: #f7f9f7;
  --pd-surface: #ffffff;
  --pd-border: #e6eae6;

  --pd-text: #263126;
  --pd-text-muted: #5f6b61;
  --pd-text-light: #8a968d;

  --pd-success: #1e9e52;
  --pd-warning: #d9a404;
  --pd-error: #c93c3c;
  --pd-info: #2d76d2;

  --pd-gradient-brand: linear-gradient(90deg, #005a1e 0%, #79c81a 100%);
}
```

### 17.1. Tokens adicionais citados no manual

Estes valores estavam nas especificações de componentes, mas não constavam do bloco CSS original. É recomendado centralizá-los quando implementar:

```css
:root {
  --pd-green-active: #022a0f;
  --pd-green-light-hover: #68b115;
  --pd-input-border: #dde3dd;
  --pd-input-placeholder: #8a968d;
  --pd-input-disabled-bg: #f0f3f0;
  --pd-input-disabled-text: #96a096;
  --pd-table-header-bg: #f1f6ef;
  --pd-table-header-border: #dce5da;
  --pd-table-row-border: #eef1ee;
  --pd-table-row-hover: #f8fcf5;
  --pd-focus-ring: rgba(121, 200, 26, 0.2);
}
```

> Os tokens de `17.1` são **transcrição/normalização de valores já descritos nas seções de componentes**, não uma nova decisão de identidade.

## 18. Fluxo recomendado de trabalho para agentes de IA

Esta seção é **adaptação operacional para agentes**; não altera o brand book original.

1. **Inspecionar o projeto:** identificar framework, estrutura, componentes existentes, tokens e assets oficiais.
2. **Verificar a logo:** localizar o asset aprovado. Caso esteja ausente, solicitar o arquivo ou usar um placeholder textual temporário claramente identificado; nunca inventar outra logo.
3. **Mapear os tokens:** reutilizar variáveis CSS ou equivalentes existentes, evitando duplicação.
4. **Construir a hierarquia:** sidebar/topbar → título e ações → formulários/filtros → tabelas/conteúdo.
5. **Implementar estados:** padrão, hover, foco, loading, sucesso, erro, vazio, disabled.
6. **Verificar responsividade e acessibilidade:** teclado, contraste, leitura e feedback.
7. **Revisar consistência:** comparar toda nova tela com os padrões deste manual antes de concluir.

### Contrato de saída sugerido para tarefas de interface

Ao finalizar uma implementação, o agente deve informar:

- **Componentes/telas modificados**.
- **Tokens utilizados** e possíveis exceções justificadas.
- **Estados cobertos** (erro, vazio, carregamento etc.).
- **Validações realizadas** (quando efetivamente executadas).
- **Pendências** que exijam definição de produto ou asset oficial.

## 19. Resumo rápido para contexto de IA

```yaml
product: ProduDoc
kind: agricultural_document_management_crud
brand:
  personality: [confiavel, claro, estavel, amigavel, agro_moderno]
  official_logo: 'documento com canto dobrado, casa, tres faixas curvas, folha'
  logo_wordmark:
    Produ: '#005A1E'
    Doc: '#79C81A'
  asset_policy: 'preservar arquivo oficial; nao recriar'
ui:
  primary: '#005A1E'
  accent: '#79C81A'
  background: '#F7F9F7'
  surface: '#FFFFFF'
  border: '#E6EAE6'
  text: '#263126'
  text_secondary: '#5F6B61'
  font_primary: Inter
  font_alternative: Manrope
  sidebar: '#005A1E'
  topbar: '#FFFFFF'
  primary_button: '#005A1E'
  secondary_button: '#79C81A com texto verde escuro'
semantics:
  success: '#1E9E52'
  warning: '#D9A404'
  error: '#C93C3C'
  info: '#2D76D2'
principles:
  - 'nao alterar logo'
  - 'reutilizar tokens'
  - 'priorizar legibilidade de dados'
  - 'nao abusar do gradiente'
  - 'garantir estados e acessibilidade'
```

---

## Observações de governança

- O conteúdo das seções **1 a 17** mantém as decisões do manual de identidade visual, reorganizadas em Markdown.
- As seções **0, 18 e 19** são instruções operacionais complementares para agentes de IA.
- A utilização de HEX oficiais da interface **não substitui** conferência das cores na arte-matriz da logo.
- Antes do lançamento, validar contraste conforme WCAG, navegação por teclado, foco visível e comportamento responsivo.
- Se uma instrução do usuário solicitar explicitamente mudança futura na identidade, documentar a revisão de versão do manual.
