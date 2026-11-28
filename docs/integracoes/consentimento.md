# Consentimento no primeiro contato (#9)

Número novo recebe o pedido de consentimento e pode responder `SIM` ou `NÃO` escrevendo ou por áudio.
Até o `SIM`, nada do que disser é guardado; ficam só o telefone, a data do pedido e a resposta. O áudio é
transcrito na própria máquina apenas para entender a resposta e apagado em seguida. O aceite fica na ficha
com data, versão do texto e canal. Textos em `packages/aplicacao/src/casos-de-uso/textos.ts`.

"Quero apagar meus dados" revoga o aceite e põe `exclusao-de-dados-pedida` na linha do tempo da ficha.
**Nada é apagado sozinho.**

## Pendências

- O pedido ainda não é enviado em áudio: quem não lê não sabe o que está sendo perguntado.
- O texto não diz qual instituição vai atender nem a finalidade completa, como a #9 pede.
- O painel não mostra o pedido de exclusão (só a API). Ficha sem instituição não aparece para ninguém atribuir.
- O download de mídia (#8) só pode baixar áudio de quem já aceitou.
- O reconhecimento de um "sim" curto falado ainda não foi medido com áudio real.
- Com `ANTHROPIC_API_KEY` definida, o texto do relato (inclusive o transcrito) vai ao provedor do extrator
  (ADR 0008). **O texto do consentimento não avisa disso.**
- A checagem automática de embargo continua bloqueada: o aceite daqui não cobre essa consulta.
