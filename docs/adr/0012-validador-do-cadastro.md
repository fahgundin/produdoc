# ADR 0012: Validador do cadastro antes de o lead chegar ao intermediário

**Status:** aceita (2026-11-28)

## Contexto

O lead que nasce no WhatsApp chega ao intermediário com dados falados, às vezes contraditórios ou
incompletos (issue #26; retorno do Sicredi: o cadastro é acompanhado à mão e o lead deve chegar
organizado). Um revisor automático aponta lacunas e contradições, mas **a decisão fica com uma pessoa**
(AGENTS.md, seção 6; pesquisa: fricções 6 e 12).

## Decisão

1. **Etapa `em-validacao`** entre `em-coleta` e `novo-lead`. O caso de uso `ValidarCadastro` roda depois de
   cada relato do agricultor enquanto a ficha está em `em-coleta` e já tem os campos mínimos (área, posse
   e atividades). Passa a ficha por `em-validacao`, anexa o relatório e segue para `novo-lead`.
2. **Verificações determinísticas primeiro**, no domínio (CPF válido, campos obrigatórios, área > 0,
   município de MT). Valem sozinhas: falha do validador não trava o lead.
3. **Porta `ValidadorDeCadastro`**: só lê. Devolve itens `faltando`, `inconsistente` ou
   `perguntar-ao-agricultor`, cada um com justificativa e evidência. O caso de uso descarta item fora do
   formato e fixa a origem em `agente`. O agente nunca altera dado, confirma campo nem orienta o agricultor.
4. **Relatório** (`RelatorioDeValidacao`) e **indicador** `pronto` ou `precisa-de-atencao` ficam na ficha e
   saem no contrato (`validacao` no detalhe, `indicadorDeValidacao` no resumo; contrato 2.5.0, compatível).
5. **Dois adaptadores**: `ValidadorPorRegras` (padrão, sem rede, usado nos testes) e `ValidadorComClaude`
   (opcional), envolvido por `ValidadorComReserva`: se o modelo falhar, as regras respondem.
6. **Provedor e modelo:** Anthropic, `claude-opus-5-5` (trocável por `ANTHROPIC_MODELO`), saída
   estruturada, esforço `low`. Prompt versionado: `validacao-de-cadastro-v1`. Mexeu no prompt ou no
   esquema, sobe a versão e entra linha nova em `DECISOES.md`.
7. **Custo:** `max_tokens` 4096, falas até 6000 caracteres (acima disso nem chama o provedor) e teto de
   500 chamadas por dia por processo (`ANTHROPIC_LIMITE_DIARIO` ajusta). Estourou, cai nas regras.
8. **Minimização (LGPD):** o provedor recebe só `EntradaDoValidador`: campos cadastrais com origem e
   confirmação, parentesco e idade dos membros, situação dos documentos e as falas, com números de 8 ou
   mais dígitos omitidos e CPF mascarado. Nunca vão CPF, telefone, nome do responsável, nome de membros
   nem o id da ficha. **Nomes que o agricultor disse na fala vão junto**; o adaptador não os remove.
9. **Consentimento:** até o consentimento registrado (#9), a política
   (`PoliticaDeProvedorDeValidacao`) só libera o provedor para **ficha fictícia**. Além disso o Claude só
   liga com `ANTHROPIC_API_KEY` e `VALIDACAO_COM_CLAUDE=sim`.
10. **Evidência checada:** o item do modelo cuja evidência de fala não aparece nas falas é descartado.

## Fora desta decisão (pendente)

- Devolver os itens `perguntar-ao-agricultor` ao agricultor pelo WhatsApp, com limite de tentativas:
  depende da coleta guiada (#12) e da devolutiva (#13).
- Mostrar o relatório e o indicador no painel (#17 e #18). O contrato já os entrega.
- Checklist cadastrável da ficha (#5) como entrada do validador.

## Consequências

- O custo por ficha é limitado e opcional; sem chave, tudo roda sem rede.
- A qualidade do validador por regras é medida numa bateria pequena (docs/integracoes/validador.md).
