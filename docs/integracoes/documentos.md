# Foto e PDF de documentos (#14)

Depois do consentimento, foto (JPEG ou PNG) ou PDF de até **10 MB** é salvo em `DOCUMENTOS_PASTA` e lido na
própria máquina (`tesseract` e `poppler`). Palavras-chave sugerem o documento, que vai para `enviado`;
`conferido` é decisão de uma pessoa. Sem reconhecer, o agricultor escolhe o número do documento.

Instalar no Arch: `sudo pacman -S tesseract tesseract-data-por poppler`.

## Pendências

- Não medido com foto real. Com imagens geradas (fictícias, uma linha de título): 6 de 6 reconhecidas quando
  retas e nítidas, 1 de 6 quando tortas (7°) e comprimidas; cerca de 0,4 s por imagem e 1,4 s no PDF escaneado.
- O painel ainda não mostra o arquivo.
- Os arquivos não têm prazo de retenção nem são apagados no pedido de exclusão.
- O limite é conferido depois de baixar o arquivo.
