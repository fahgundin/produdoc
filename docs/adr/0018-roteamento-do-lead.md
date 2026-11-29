# ADR 0018: Roteamento do lead para a instituição certa

**Status:** proposta (2026-11-29), issue #27.

## Contexto

Depois da validação (#26), todo lead ia para a fila geral, visível a todas as instituições, e alguém
precisava fazer a triagem à mão. A pesquisa mostra que entrar por uma instituição que o produtor já
conhece reduz golpe e desconfiança (`analise-ideia-central-projeto.md`, fricção 13), e o retorno do
Sicredi foi que o intermediário quer receber direto os leads da área dele. O agricultor já diz, no áudio,
onde mora ou quem o atende ("sou do Sicredi de Poconé", "o técnico da Empaer é o Fulano"), e pode mandar
a localização pelo WhatsApp ou chegar por um QR impresso na cooperativa.

## Decisão

1. **Cadastro simples da instituição** (`Instituicao`, `dominio/src/roteamento`): nome, tipo
   (cooperativa de crédito, banco, ATER, sindicato, ONG, órgão público), municípios de MT onde atende,
   apelidos e as pessoas que o agricultor pode citar (com o login delas, quando houver). O id é o mesmo
   `instituicaoId` dos usuários. Só o administrador da instituição cadastra a própria. O código de
   convite (`PD-XXXXXX`) nasce no primeiro cadastro e nunca muda: o QR impresso continua valendo.
2. **Ordem de decisão** (`decidirRoteamento`, função pura do domínio): **convite → instituição ou pessoa
   citada → município de atuação → fila geral da UF**. Mais de uma citada: vale a única que atende no
   município da ficha; sem isso, o agricultor recebe **uma pergunta** com as opções numeradas e responde
   com o número ou o nome. Duas ou mais instituições no mesmo município, sem citação, ficam na fila geral:
   não há critério para preferir uma delas sem a família dizer.
3. **Quando roda** (`RotearLead`): logo depois da validação, e de novo a cada mensagem enquanto o lead
   está na fila geral (o município ou a citação podem chegar depois). Só para ficha do WhatsApp em
   `novo-lead`, **com consentimento** (#9), ainda sem instituição e sem pergunta pendente. A atribuição
   automática nunca é refeita sozinha.
4. **Motivo na linha do tempo:** o evento `ficha-atribuida` ganhou `motivo` (`convite`, `citacao`,
   `municipio`, `reencaminhado`), sem tipo de evento novo (o painel já mostra a atribuição). A família
   recebe o aviso "Seu cadastro foi para X, em Município".
5. **Refazer:** quem recebeu o lead (dono ou administrador) o passa a outra instituição cadastrada
   (`POST /leads/{id}/reencaminhar`), com motivo `reencaminhado` e novo aviso à família. Dentro da
   instituição, a distribuição continua pela atribuição de sempre.
6. **Município dito pelo agricultor:** regra determinística, sem IA (`municipioCitado`): só com a
   preposição ("em Poconé", "de Cáceres") numa frase sobre onde a própria família mora, sem outra pessoa
   ("meu filho mora em") nem passado ("morava em"); dois municípios na fala não decidem. Preenche só a
   ficha do WhatsApp **sem município**: o primeiro que chega vale e o do painel nunca é trocado. Fica
   marcado como vindo do agricultor (`origemDoMunicipio`) e **não entra no perfil** que escolhe as
   exigências do checklist (é rascunho, PROJETO.md princípio 5).
7. **Localização do WhatsApp:** nova porta `LocalizadorDeMunicipio`. O adaptador
   `LocalizadorPorSedeMunicipal` escolhe a **sede municipal mais próxima** numa tabela estática das 142
   sedes de MT (base pública derivada do IBGE), sem rede; fora de MT ou a mais de 150 km de uma sede, não
   decide. A coordenada exata fica **só na ficha** (dado pessoal): não sai na API, na fila nem na linha do
   tempo, que mostra só "[localização enviada: Município, aproximado]". Antes do aceite, a localização não
   é guardada.
8. **Código de convite antes do aceite:** o código do QR é guardado mesmo antes da resposta ao
   consentimento, porque é da instituição e não da família; ele só decide alguma coisa depois do aceite
   e da validação.
9. Nova porta `RepositorioDeInstituicoes`, com adaptadores em memória e PostgreSQL (migration 0004).

## Consequências

- Perto da divisa entre municípios, ou numa propriedade longe da sede em município grande, a localização
  pode apontar o vizinho. Por isso o município fica marcado como vindo do agricultor, a linha do tempo diz
  "aproximado" e o intermediário pode reencaminhar. Trocar por um adaptador com os limites oficiais do
  IBGE não muda a porta.
- A citação é por nome e apelido cadastrados: apelido genérico demais (ex.: "a cooperativa") pode casar
  com mais de uma instituição; nesse caso o agricultor é perguntado.
- O painel ainda não tem tela para o cadastro da instituição nem botão de reencaminhar (o painel é de
  outra frente): as rotas estão no contrato para quando a tela vier.
- Contrato 3.14.0, compatível: rotas novas e campos opcionais.
