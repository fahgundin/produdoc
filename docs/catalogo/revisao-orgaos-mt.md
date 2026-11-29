# Revisão dos órgãos emissores do catálogo inicial (MT) — #134

**Status: aguardando revisão humana.** Este arquivo é só a lista do que precisa ser conferido. Nada aqui
foi confirmado: nenhum órgão, regra ou prazo do catálogo mudou (AGENTS.md, seção 1, item 4).

Fontes de partida:

- [mapa-orgaos-mt-credito-rural](https://github.com/fahgundin/desafio3-hackathon-impacthub/blob/main/pesquisa/analises/mapa-orgaos-mt-credito-rural.md)
  — rascunho, confiança média. Ponto de partida, não confirmação.
- [SIMCAR / canais oficiais da Sema-MT](https://www.sema.mt.gov.br/site/index.php/simcar) — a conferir (#94).

## Pontos a revisar

| Requisito (id)                                       | Hoje no catálogo                                     | Ponto levantado na pesquisa                                                            | Fonte oficial | Revisado por | Decisão |
| ---------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------- | ------------ | ------- |
| CAR (`car`)                                          | Sicar (Serviço Florestal Brasileiro), `car.gov.br`   | Atribui o CAR em MT à SEMA-MT (SIMCAR)                                                 |               |              |         |
| Comprovante da terra (`comprovante-terra`)           | INCRA ou cartório de registro de imóveis             | Cita o Incra (assentamentos e títulos) e o Intermat (terras e assentamentos estaduais) |               |              |         |
| Consulta de embargo (`consulta-embargo`)             | Ibama                                                | Também atribui embargos à SEMA-MT; o item atual trata só do Ibama                      |               |              |         |
| CAF (`caf`)                                          | Ministério do Desenvolvimento Agrário (MDA)          | Atribui o CAF ao MDA; conferir se falta indicar onde é emitido em MT                   |               |              |         |
| Comprovante de residência (`comprovante-residencia`) | sem órgão                                            | Decidir se há órgão a informar; se não houver, manter sem                              |               |              |         |
| CPF (`cpf`)                                          | Receita Federal                                      | A pesquisa não trata; conferir                                                         |               |              |         |
| RG / CNH (`identidade`)                              | Secretaria de Segurança Pública (RG) ou Detran (CNH) | A pesquisa não trata; conferir                                                         |               |              |         |

Preencha "Fonte oficial" (link), "Revisado por" e "Decisão" de cada linha antes de alterar
`packages/dominio/src/checklist/catalogo-inicial.ts`.

## Como a revisão chega aos bancos e às fichas já criados

1. **Quem revisar** altera o conteúdo em `catalogo-inicial.ts` e troca o revisor do seed para
   `seed-inicial: <nome>` (ver o comentário do arquivo). O PR precisa de revisão humana e cita a fonte.
2. **Bancos já criados:** ao subir a API, `CarregarCatalogoInicial` atualiza o requisito cujo conteúdo
   mudou no seed **somente se** o último revisor dele for o seed (`seed-inicial`, com ou sem nome). Requisito
   revisado, ativado ou inativado por uma pessoa pelo painel (#25) nunca é sobrescrito. Nesse caso o
   administrador da instituição ajusta o requisito pelo painel.
3. **Fichas existentes:** não mudam sozinhas. Cada ficha guarda uma cópia do requisito (ADR 0014) e o
   histórico dela é append-only. O intermediário altera o item da ficha pelo ajuste do checklist.
4. **Dados de demonstração:** as fichas `demo-*` são regravadas ao reiniciar a API, a partir do catálogo
   já atualizado; não precisam de passo à parte.
5. O **modelo** (`mt-documentos-basicos`) não é sincronizado; mudar a lista de requisitos de um modelo
   continua sendo ação do administrador pelo painel.
