# Validador do cadastro (#26)

Decisão e limites: [ADR 0012](../adr/0012-validador-do-cadastro.md).

## Como funciona

1. O agricultor fala no WhatsApp; o relato vira rascunho na ficha (#11).
2. Com área, posse e atividades preenchidas, `ValidarCadastro` roda as verificações determinísticas
   (domínio) e depois o `ValidadorDeCadastro`.
3. A ficha passa por `em-validacao` e vai a `novo-lead` com o relatório e o indicador
   (`pronto` ou `precisa-de-atencao`).
4. O validador só aponta. Quem corrige é o agricultor (devolutiva, #13) ou o intermediário.

## Ligar o Claude

Por padrão valem só as regras (sem rede). Para ligar o modelo, no `.env`:

```
ANTHROPIC_API_KEY=...
VALIDACAO_COM_CLAUDE=sim
```

Mesmo ligado, só ficha **fictícia** vai ao provedor (sem consentimento registrado, #9). Qualquer falha
volta para as regras.

## Taxa de acerto

Bateria em `apps/api/test/validacao.test.ts`: 12 fichas fictícias, 7 com problema conhecido (posse
diferente da dita, dois tipos de posse, área diferente da dita) e 5 sem problema (incluindo negação
"não arrendo" e área aproximada).

| Validador            | Acertos                                   | Taxa |
| -------------------- | ----------------------------------------- | ---- |
| `ValidadorPorRegras` | 12/12                                     | 100% |
| `ValidadorComClaude` | não medido (exige chave e custa chamadas) | n/d  |

Leitura honesta: a bateria é pequena e foi escrita junto com as regras, então 100% não prova
generalização. O teste exige no mínimo 90% e imprime os erros. Antes de usar o Claude de verdade,
rodar a mesma bateria com ele e registrar a taxa aqui.
