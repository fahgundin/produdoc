/** Endereços de loopback (IPv4, IPv6 e IPv4 mapeado em IPv6). */
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export const ehLoopback = (endereco: string | undefined): boolean =>
  endereco !== undefined && LOOPBACK.has(endereco);

interface Requisicao {
  socket: { remoteAddress?: string | undefined };
}
interface Resposta {
  statusCode: number;
  setHeader(nome: string, valor: string): void;
  end(corpo: string): void;
}

/**
 * Middleware do Vite: recusa quem não vem de loopback, mesmo com `vite --host` (a linha de comando
 * sobrepõe o `host` do config). Sem isso, o proxy repassaria a rede inteira ao listener de debug.
 */
export function guardaLoopback(req: Requisicao, res: Resposta, seguir: () => void): void {
  if (ehLoopback(req.socket.remoteAddress)) return seguir();
  res.statusCode = 403;
  res.setHeader('content-type', 'application/json');
  res.end(
    JSON.stringify({
      codigo: 'DEBUG_RESTRITO',
      mensagem: 'O app de debug só atende a máquina local (não use --host)',
    }),
  );
}
