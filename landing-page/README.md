# Landing page do ProduDoc

Página institucional estática com a identidade visual oficial, demonstração ilustrativa do atendimento e chamadas para o formulário de interesse.

## Abrir

Abra `index.html` no navegador mantendo os demais arquivos e a pasta `assets` juntos. Para servir localmente, execute `python3 -m http.server 4173` nesta pasta.

## Formulário

Os cinco botões de interesse apontam para https://forms.gle/Z1pC9aYkNcNgnxcu6. Para trocar o destino, atualize `config.js` e os links `.interest-link` do HTML (fallback sem JavaScript). Nenhum dado é coletado ou armazenado por esta página.

## Conteúdo e assets

- Identidade: [manual oficial](../docs/identidade-visual/ProduDoc_Design_System_AI.md). Logo original preservada.
- Conteúdo: escopo do ProduDoc e pesquisa sobre acompanhamento por WhatsApp e painel. Demonstração com dados fictícios, sem garantia de concessão de crédito.
- Fotografia ilustrativa: asset Unsplash `photo-1500382017468-9049fed747ef`, baixado de https://images.unsplash.com/photo-1500382017468-9049fed747ef . Não representa um cliente ou local específico do projeto.
- Fonte Inter: https://github.com/rsms/inter, licença SIL Open Font License incluída em `assets/INTER-LICENSE.txt`.

A página é independente da API e do painel. Não precisa de build, instalação de dependências ou configuração de ambiente.

## Verificação

Com as dependências do monorepo instaladas, execute `node --test landing-page/landing.test.cjs` na raiz.
Os testes verificam os CTAs, a demonstração, o aviso de prévia e os links locais, sem acesso à rede.
