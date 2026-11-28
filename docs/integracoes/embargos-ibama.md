# Checagem de embargo do Ibama

Alimenta o documento `consulta-embargo` (camada 4) da ficha a partir dos **dados abertos do Ibama**.
Fundamento: ficha de fonte `2026-ibama-termos-de-embargo` do repositório de pesquisa.

## Fonte

- Publicação: Ibama, _Fiscalização – Termo de Embargo_, Portal de Dados Abertos
  (<https://dadosabertos.ibama.gov.br/dataset/fiscalizacao-termo-de-embargo>).
- Arquivo: `https://stibamadadosabertosprd.blob.core.windows.net/dados-abertos/dados/TERMOS_DE_EMBARGO/TERMO_EMBARGO/termo_de_embargo.csv`
  (cerca de 215 MB, nacional, CSV com `;` e todos os campos entre aspas; o cabeçalho tem 52 colunas).
- O arquivo bruto traz **nome e CPF/CNPJ** dos embargados. Por isso ele nunca é versionado nem guardado:
  a carga lê em fluxo e descarta o resto.

Colunas usadas: `CPF_CNPJ_EMBARGADO` (só dígitos, 11 ou 14), `NUM_TAD` e `SER_TAD` (número e série do
termo, ex. `569404-E`; termos novos têm código alfanumérico sem série), `DAT_EMBARGO`, `UF`, `MUNICIPIO`,
`SIT_CANCELADO`, `DES_STATUS_FORMULARIO` e `SIT_DESEMBARGO`.

**Embargo ativo** (mesma definição da pesquisa): `SIT_CANCELADO` diferente de `S`, status diferente de
`Cancelado`, `Excluído` e `Substituído por outro`, e `SIT_DESEMBARGO` diferente de `S`.

## Como funciona

```
Ibama (CSV) ──embargos:atualizar──▶ base indexada (JSON) ──▶ ConsultaDeEmbargosEmArquivo ──▶ ChecarEmbargoDaFicha
  215 MB, com nomes        só ativos, só documento + termo        em memória, recarrega se        consulta-embargo:
                           + data + UF + município               o arquivo mudar (1 h)           conferido | irregular
```

- **Porta** `ConsultaDeEmbargos` (`packages/aplicacao`): `consultarPorCpf(cpf)` devolve `{ dataDaBase, termos }`.
  Base não carregada gera `BASE_DE_EMBARGOS_INDISPONIVEL` (HTTP 503): nunca "sem embargo" por falta de dado.
- **Adaptador** `ConsultaDeEmbargosEmArquivo` (`apps/api/src/adaptadores/saida/embargos-ibama`): lê a base
  indexada, mantém em memória por documento e a recarrega quando o arquivo muda (temporizador de
  `EMBARGOS_RECARGA_MINUTOS`, padrão 60). Consultar não usa rede nem disco.
- **Caso de uso** `ChecarEmbargoDaFicha`: só roda com CPF informado. Sem termo ativo grava `conferido`;
  com termo grava `irregular` com a observação `Embargo ativo no Ibama: <número> (<data>), .... Base do Ibama de <AAAA-MM-DD>.`
  O resultado da API traz `dataDaBase` e a lista de `termos`.
- **Rota** `POST /fichas/{id}/checagens/embargo` (painel, autenticada): ver [contratos](../contratos/README.md).
  Respeita a visibilidade por instituição (`AcessoAFichas`) e entra na trilha de acesso como `alterou`.

### Por que a base não vai para o PostgreSQL (MVP)

A base é derivada e descartável (se perder, baixa de novo), tem poucas dezenas de milhares de termos ativos
e é só leitura. Um arquivo JSON gravado de forma atômica e indexado em memória basta, não exige migration e
não mistura dado de fonte externa com as fichas. Se a base crescer, ou várias instâncias precisarem
compartilhá-la, vira uma tabela com migration nova e a bateria de contrato da porta.

## Como atualizar a base

```bash
# base real (baixa ~215 MB; use quando quiser, o Ibama atualiza com frequência)
pnpm --filter @produdoc/api embargos:atualizar

# desenvolvimento e demonstração, sem rede: amostra FICTÍCIA no formato do Ibama
pnpm --filter @produdoc/api embargos:atualizar --arquivo dados/termo_de_embargo_amostra.csv --data-da-base 2026-11-27
```

A base indexada vai para `apps/api/dados/embargos-ibama.json` (ignorado pelo git; `EMBARGOS_BASE_ARQUIVO`
muda o caminho). A API em execução recarrega sozinha. O comando só é chamado por uma pessoa (ou por um
agendador do ambiente, ex. cron diário); **testes nunca usam rede**. A data da base é `ULTIMA_ATUALIZACAO_RELATORIO` do CSV (a fonte melhor); sem ela, o `Last-Modified` do
download ou a modificação do arquivo local; `--data-da-base` vale primeiro e precisa ser `AAAA-MM-DD`. Download com erro, base vazia ou data da base futura (mais de 1 dia à frente de hoje, vale para `--data-da-base`, para a do CSV e para o `Last-Modified`) não altera a base atual. A data do CSV vem só do primeiro registro.

Na amostra fictícia (`apps/api/dados/termo_de_embargo_amostra.csv`) o CPF de teste `111.444.777-35` tem dois
termos ativos, e os demais casos (cancelado, desembargado, CNPJ, sem documento, data impossível) cobrem as regras.

## Desligada até a #9 (decisão do dono)

A rota `POST /fichas/{id}/checagens/embargo` fica **desligada por padrão**: responde **403
`CHECAGEM_DE_EMBARGO_DESLIGADA`**. `EMBARGOS_CHECAGEM=sim` liga **só para demonstração**, e então ela só aceita
ficha fictícia (a definição única de `apps/api/src/dados-ficticios.ts`: `demo-*` e telefones fictícios); outra
ficha responde **403 `CHECAGEM_SO_FICHA_FICTICIA`**. Quando a #9 entrar, a checagem passa a exigir o
consentimento do agricultor (registrado em `DECISOES.md`), e `executarAutomatica` deve registrar na trilha de
acesso (usuário `sistema`, ação `consultou-embargo`).

## Idade da base e atualização periódica

- `EMBARGOS_IDADE_MAXIMA_DIAS` (inteiro >= 1, padrão 30): base com `dataDaBase` mais velha que isso responde
  **503 `BASE_DE_EMBARGOS_DESATUALIZADA`** e nunca `conferido`. Inválido ou 0 é recusado, com aviso no log, e vale o padrão.
- `EMBARGOS_RECARGA_MINUTOS` (inteiro >= 1, padrão 60) segue a mesma regra de validação.
- O download (`embargos:atualizar`) **não tem agendador no MVP**: é tarefa operacional, ex. cron diário
  (`0 4 * * * cd /app && pnpm --filter @produdoc/api embargos:atualizar`). Sem ela, a base passa do limite e a
  checagem para de responder, em vez de responder com dado velho.
- Base com `dataDaBase` inválida (vazia, lixo, fora do calendário) é recusada na leitura; data no futuro (além de 1 dia de folga) responde **503 `BASE_DE_EMBARGOS_INDISPONIVEL`**, nunca "sem embargo".
- Base ausente, corrompida e ilegível (permissão, caminho) são distintas (mensagens e log próprios); duas cargas simultâneas viram uma.

## Consentimento e LGPD

- A base guarda **só** o documento normalizado, número do termo, data, UF e município. **Nome do embargado
  nunca é gravado.** CPF não é logado.
- Até a #9 (consentimento) existir, a checagem fica desligada (ver acima) e, ligada, só aceita ficha fictícia.
  **Não há checagem automática nem em lote.**
- A regra da checagem automática já está pronta e testada (`ChecarEmbargoDaFicha.executarAutomatica` exige a
  porta `ConsentimentoDeConsulta`), mas nada a chama, e o adaptador atual (`SemConsentimentoRegistrado`)
  responde sempre `false`. A #9 troca esse adaptador.
- A observação gravada no documento tem número e data do termo (dado público do Ibama), nunca nome; cita no
  máximo os 5 mais recentes, sem repetir, e "e mais N" (a resposta da checagem traz todos).

## Limitações

- **Base defasada:** vale até a `dataDaBase`. Embargo lavrado depois não aparece. O resultado mostra a data.
- **Só o Ibama.** Não inclui SEMA-MT nem ICMBio (a pesquisa estima mais embargos ativos somando as bases).
  `conferido` significa "sem embargo do Ibama na base de tal data", não "regular".
- **Só por CPF.** Imóvel embargado em nome de CNPJ, de outra pessoa (arrendatário, ex-dono) ou de um
  familiar não é detectado. A base indexa CNPJ, mas a ficha só consulta o CPF do responsável.
- **Falsos positivos e negativos:** o cruzamento é por número de documento (sem homônimos), mas o embargo
  pode ser de área que a família já não ocupa, ou já ter sido regularizado e ainda não constar como
  desembargo. A decisão final é do intermediário, que deve conferir o termo.
- **Qualidade da fonte:** há termos sem CPF/CNPJ (não entram) e datas impossíveis (ex. ano 2925); a data é
  omitida quando é posterior à da base, mas o termo continua valendo.
- **Mudança de formato do CSV:** a carga confere o cabeçalho (`CPF_CNPJ_EMBARGADO`, `NUM_TAD`, `SER_TAD`,
  `DAT_EMBARGO`, `SIT_CANCELADO`, `DES_STATUS_FORMULARIO`, `SIT_DESEMBARGO`, `UF`, `MUNICIPIO`). Faltando
  qualquer uma, a carga falha com erro claro e a base atual continua valendo, em vez de tratar tudo como
  ativo. O teste usa um CSV de cabeçalho alterado; a amostra do repositório não detectaria a mudança da fonte.
