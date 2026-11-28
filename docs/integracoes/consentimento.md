# Consentimento no primeiro contato (#9)

Número novo recebe o pedido de consentimento e pode responder `SIM` ou `NÃO` escrevendo ou por áudio.
Até o `SIM`, nada do que disser é anotado; ficam só o telefone, a data do pedido e a resposta. Só é
transcrito, na própria máquina, o áudio de até 10 segundos de quem recebeu a pergunta e ainda não
respondeu; a cópia local é apagada em seguida. Quem disse `NÃO` precisa escrever para mudar de ideia.
O aceite fica na ficha com data, versão do texto e canal.

**A Evolution pode guardar a mensagem no banco dela** (`DATABASE_SAVE_DATA_NEW_MESSAGE`), e o download só
foi testado com isso ligado. Apagar a nossa cópia não apaga a dela; por isso nenhum texto ao agricultor
promete que o áudio não é guardado.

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
