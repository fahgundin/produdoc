# Foto e PDF de documentos (#14)

Depois do consentimento, foto (JPEG ou PNG) ou PDF de até **10 MB** é salvo em `DOCUMENTOS_PASTA` e lido na
própria máquina (`tesseract` e `poppler`). Palavras-chave sugerem o documento, que vai para `enviado`;
`conferido` é decisão de uma pessoa. Sem reconhecer, o agricultor escolhe o número do documento.

Instalar no Arch: `sudo pacman -S tesseract tesseract-data-por poppler`.

## Pendências

- Não medido com foto real: os testes usam programas falsos no lugar do OCR.
- O painel ainda não mostra o arquivo.
- Os arquivos não têm prazo de retenção nem são apagados no pedido de exclusão.
- O limite é conferido depois de baixar o arquivo.
