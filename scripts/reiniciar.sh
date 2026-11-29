#!/usr/bin/env bash
# Reinicia o ambiente local de desenvolvimento: para o que estiver rodando deste repositório, garante o
# PostgreSQL (com volume: as fichas sobrevivem ao reinício) e a Evolution, e sobe API e painel.
# Não apaga dados e não altera o .env. Ctrl+C encerra a API e o painel.
#
#   ./scripts/reiniciar.sh               reinicia tudo
#   ./scripts/reiniciar.sh --evolution   reinicia também os contêineres da Evolution
#   ./scripts/reiniciar.sh --sem-install pula o "pnpm install"
#   ./scripts/reiniciar.sh --parar       só para a API e o painel
#
# Variáveis: PRODUDOC_PG_PORTA (5432), PRODUDOC_EVOLUTION_DIR (../evolution-teste).
set -euo pipefail

RAIZ=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
PG_NOME=produdoc-pg
PG_VOLUME=produdoc-pg-dados
PG_PORTA=${PRODUDOC_PG_PORTA:-5432}
EVOLUTION_DIR=${PRODUDOC_EVOLUTION_DIR:-$RAIZ/../evolution-teste}

reiniciar_evolution=nao
instalar=sim
so_parar=nao
for opcao in "$@"; do
  case $opcao in
    --evolution) reiniciar_evolution=sim ;;
    --sem-install) instalar=nao ;;
    --parar) so_parar=sim ;;
    -h | --help) sed -n '2,12p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//' && exit 0 ;;
    *) echo "Opção desconhecida: $opcao (veja --help)" >&2 && exit 2 ;;
  esac
done

avisar() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

# API, painel e debug DESTE repositório (outros worktrees, shells e testes ficam de fora).
processos() {
  local dir pid pasta linha
  for dir in /proc/[0-9]*; do
    pid=${dir#/proc/}
    pasta=$(readlink "$dir/cwd" 2>/dev/null) || continue
    [[ $pasta == "$RAIZ" || $pasta == "$RAIZ"/apps/* ]] || continue
    case $(cat "$dir/comm" 2>/dev/null) in bash | sh | fish | zsh | claude) continue ;; esac
    linha=$(tr '\0' ' ' <"$dir/cmdline" 2>/dev/null) || continue
    if [[ $linha =~ (vite(\.js)?|tsx[^ ]*|src/servidor\.ts)( |$) || $linha =~ pnpm.*\ (dev|start)\ ?$ ]]; then
      echo "$pid"
    fi
  done
}

parar() {
  local pids
  mapfile -t pids < <(processos)
  [[ ${#pids[@]} -eq 0 ]] && return 0
  avisar "Parando a API e o painel (${#pids[@]} processos)"
  kill "${pids[@]}" 2>/dev/null || true
  for _ in $(seq 20); do
    [[ -z $(processos) ]] && return 0
    sleep 0.5
  done
  mapfile -t pids < <(processos)
  [[ ${#pids[@]} -gt 0 ]] && kill -9 "${pids[@]}" 2>/dev/null || true
}

subir_banco() {
  # DATABASE_URL do ambiente ou do .env tem preferência: o banco é seu.
  if [[ -n ${DATABASE_URL:-} ]] || grep -qE '^DATABASE_URL=.+' "$RAIZ/.env" 2>/dev/null; then
    avisar 'Usando a DATABASE_URL que já está definida'
    return 0
  fi
  avisar "PostgreSQL ($PG_NOME, porta $PG_PORTA, volume $PG_VOLUME)"
  if docker container inspect "$PG_NOME" >/dev/null 2>&1; then
    docker start "$PG_NOME" >/dev/null
    PG_PORTA=$(docker port "$PG_NOME" 5432/tcp | head -n1 | sed 's/.*://')
  else
    # Só em 127.0.0.1: a senha é de desenvolvimento.
    docker run -d --name "$PG_NOME" --restart unless-stopped \
      -e POSTGRES_USER=produdoc -e POSTGRES_PASSWORD=produdoc -e POSTGRES_DB=produdoc \
      -p "127.0.0.1:$PG_PORTA:5432" -v "$PG_VOLUME:/var/lib/postgresql/data" \
      postgres:17-alpine >/dev/null
  fi
  # Pela rede (-h): na primeira subida o servidor provisório responde só pelo socket.
  for _ in $(seq 60); do
    if docker exec "$PG_NOME" pg_isready -h 127.0.0.1 -U produdoc -d produdoc >/dev/null 2>&1; then
      export DATABASE_URL="postgres://produdoc:produdoc@127.0.0.1:$PG_PORTA/produdoc"
      return 0
    fi
    sleep 1
  done
  echo "O PostgreSQL não respondeu; veja: docker logs $PG_NOME" >&2
  exit 1
}

subir_evolution() {
  [[ -f $EVOLUTION_DIR/docker-compose.yml ]] || return 0
  avisar 'Evolution (WhatsApp)'
  (
    cd "$EVOLUTION_DIR"
    docker compose up -d
    [[ $reiniciar_evolution == nao ]] || docker compose restart
  ) || echo 'AVISO: a Evolution não subiu; o WhatsApp não vai funcionar.' >&2
}

cd "$RAIZ"
parar
[[ $so_parar == sim ]] && exit 0
subir_banco
subir_evolution
if [[ $instalar == sim ]]; then
  avisar 'Dependências'
  pnpm install
fi
avisar 'API em http://localhost:3333 e painel em http://localhost:5173 (Ctrl+C encerra)'
exec pnpm dev
