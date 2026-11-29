# Revisão dos órgãos emissores do catálogo inicial (MT) — #134

**Status: revisado por Guilherme Magalhães em 2026-11-29.** Só o CAF mudou; os outros seis requisitos foram
conferidos e mantidos como estavam. A confirmação dos seis foi dada pela pessoa que revisou, sem um link de
fonte por requisito (só o CAF tem fonte registrada, porque só ele mudou).

Fontes de partida:

- [mapa-orgaos-mt-credito-rural](https://github.com/fahgundin/desafio3-hackathon-impacthub/blob/main/pesquisa/analises/mapa-orgaos-mt-credito-rural.md)
  — rascunho, confiança média. Ponto de partida, não confirmação.
- [SIMCAR / canais oficiais da Sema-MT](https://www.sema.mt.gov.br/site/index.php/simcar) — a conferir (#94).
- [CAF — Empaer-MT](https://www.empaer.mt.gov.br/caf-cadastro-da-agricultura-familiar) — fonte da mudança no CAF.

## Resultado da revisão

| Requisito (id)                                       | Órgão no catálogo                                    | Ponto levantado na pesquisa                                                            | Decisão                                                                   |
| ---------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| CAR (`car`)                                          | Sicar (Serviço Florestal Brasileiro), `car.gov.br`   | Atribui o CAR em MT à SEMA-MT (SIMCAR)                                                 | Mantido (conferido)                                                       |
| Comprovante da terra (`comprovante-terra`)           | INCRA ou cartório de registro de imóveis             | Cita o Incra (assentamentos e títulos) e o Intermat (terras e assentamentos estaduais) | Mantido (conferido)                                                       |
| Consulta de embargo (`consulta-embargo`)             | Ibama                                                | Também atribui embargos à SEMA-MT; o item atual trata só do Ibama                      | Mantido (conferido)                                                       |
| CAF (`caf`)                                          | MDA; em Mato Grosso, Empaer (antes: só o MDA)        | Atribui o CAF ao MDA; conferir se falta indicar onde é emitido em MT                   | **Alterado:** Empaer indicada; link de referência passa a ser o da Empaer |
| Comprovante de residência (`comprovante-residencia`) | sem órgão                                            | Decidir se há órgão a informar; se não houver, manter sem                              | Mantido (conferido)                                                       |
| CPF (`cpf`)                                          | Receita Federal                                      | A pesquisa não trata; conferir                                                         | Mantido (conferido)                                                       |
| RG / CNH (`identidade`)                              | Secretaria de Segurança Pública (RG) ou Detran (CNH) | A pesquisa não trata; conferir                                                         | Mantido (conferido)                                                       |

## Como a revisão chega aos bancos e às fichas já criados

1. **Conteúdo e revisor:** o conteúdo está em `catalogo-inicial.ts`, e o revisor do seed passou a ser
   `seed-inicial: Guilherme Magalhães` (ver o comentário do arquivo).
2. **Bancos já criados:** ao subir a API, `CarregarCatalogoInicial` atualiza o requisito cujo conteúdo
   mudou no seed **somente se** o último revisor dele for o seed (`seed-inicial`, com ou sem nome). Hoje
   isso atinge só o CAF. Requisito revisado, ativado ou inativado por uma pessoa pelo painel (#25) nunca é
   sobrescrito; nesse caso o administrador da instituição ajusta o requisito pelo painel. Os outros seis
   não mudam de conteúdo nem de data de revisão.
3. **Fichas existentes:** não mudam sozinhas. Cada ficha guarda uma cópia do requisito (ADR 0014) e o
   histórico dela é append-only. O intermediário altera o item da ficha pelo ajuste do checklist.
4. **Dados de demonstração:** as fichas `demo-*` são regravadas ao reiniciar a API, a partir do catálogo
   já atualizado; não precisam de passo à parte.
5. O **modelo** (`mt-documentos-basicos`) não é sincronizado; mudar a lista de requisitos de um modelo
   continua sendo ação do administrador pelo painel.
