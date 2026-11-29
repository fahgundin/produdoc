# Persistência

A API guarda fichas, usuários e a trilha de acesso no **PostgreSQL** quando `DATABASE_URL` está
definida. Sem ela, usa os adaptadores em memória (os dados se perdem ao reiniciar). A decisão está na
[ADR 0006](adr/0006-postgresql-com-pg-e-sql.md).

## Rodar com PostgreSQL

```bash
docker run -d --name produdoc-pg -e POSTGRES_USER=produdoc -e POSTGRES_PASSWORD=produdoc \
  -e POSTGRES_DB=produdoc -p 5432:5432 postgres:17-alpine
echo 'DATABASE_URL=postgres://produdoc:produdoc@localhost:5432/produdoc' >> .env
pnpm dev
```

As migrations pendentes são aplicadas ao subir a API. Com `DADOS_FICTICIOS` ligado, as fichas `demo-*` e
os logins de demonstração são regravados a cada reinício e **voltam ao estado inicial**; fichas criadas
por você continuam como estão.

Ou use `./scripts/reiniciar.sh`, que faz isso sem mexer no `.env`: sobe o contêiner `produdoc-pg` com o
volume `produdoc-pg-dados` e passa a `DATABASE_URL` à API. Rodando só `pnpm dev`, sem a variável, a API
volta à memória.

## Modelo

| Tabela                  | O que guarda                                                                                                                       |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `fichas`                | a ficha inteira em `documento` (JSONB), mais `telefone` (único), `uf`, `municipio`, `etapa` e `instituicao_id` para filtrar a fila |
| `usuarios`              | usuários da plataforma (senha já cifrada)                                                                                          |
| `acessos_a_fichas`      | trilha de acesso, append-only, sem chave estrangeira (sobrevive à exclusão da ficha)                                               |
| `entradas_do_whatsapp`  | caixa de entrada: mensagem recebida (apagada ao concluir), estado, tentativas e erro (#47)                                         |
| `respostas_do_whatsapp` | caixa de saída: resposta ao agricultor, estado e tentativas (#47)                                                                  |
| `migracoes`             | versões já aplicadas                                                                                                               |

A ficha é um agregado: ela é salva e lida inteira. As colunas ao lado do JSONB são sempre derivadas do
documento ao salvar, então nunca divergem dele.

A migração `0003_catalogo_de_requisitos` cria as tabelas `requisitos` e `modelos_de_checklist`.
O checklist pr?prio de cada ficha fica no JSONB de `fichas`. Ao ler fichas do formato anterior,
a aplicação preserva as situações, observações, datas e anexos dos documentos.

## Migrations

- Arquivos `apps/api/src/adaptadores/saida/postgres/migracoes/NNNN_nome.sql`, aplicados em ordem, cada um
  numa transação, com advisory lock para duas instâncias não migrarem juntas.
- **Migration aplicada nunca é editada.** Correção ou mudança = migration nova.
- Mudou a forma da `FotoDaFicha`? Se o campo novo for opcional, `FichaFamilia.restaurar` dá o valor padrão
  (como já acontece com `dadosCadastrais`, `etapa`, `acoes`, `impedimentos` e `avaliacoesAmbientais`). Se não for, escreva uma migration que atualize os
  documentos e registre a decisão em ADR.

## Testes

A mesma bateria (`apps/api/test/contratos-das-portas.ts`) roda contra a memória e contra o PostgreSQL. Para
rodar a parte do PostgreSQL localmente, use um banco **só de teste**, porque os testes apagam as tabelas:

```bash
docker run -d --name produdoc-pg-teste -e POSTGRES_USER=produdoc -e POSTGRES_PASSWORD=produdoc \
  -e POSTGRES_DB=produdoc_teste -p 5433:5432 postgres:17-alpine
PRODUDOC_TESTE_PG=postgres://produdoc:produdoc@localhost:5433/produdoc_teste pnpm test
```

Sem `PRODUDOC_TESTE_PG`, esses testes são pulados localmente. **No CI eles são obrigatórios**: o workflow
sobe um PostgreSQL de serviço, e o teste falha se rodar no CI sem banco.

Adaptador novo de persistência = passar nessa bateria inteira.
