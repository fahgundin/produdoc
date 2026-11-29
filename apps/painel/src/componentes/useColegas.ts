import type { ColegaDto, UsuarioDto } from '@produdoc/contratos';
import { useEffect, useState } from 'react';
import { sessaoExpirou } from '../servicos/cliente-api';

/**
 * Nome de uma pessoa da instituição para mostrar na tela: "Você" para quem está logado, o nome da lista
 * de colegas e, para quem não está nela (inativo, ou lista que não carregou), o próprio id.
 */
export const nomeDaPessoa = (id: string, usuario: UsuarioDto, colegas: readonly ColegaDto[]) =>
  id === usuario.id ? 'Você' : (colegas.find((c) => c.id === id)?.nome ?? id);

/**
 * Carrega a lista de colegas (só id e nome) quando `precisa`. Os nomes são um enfeite: se a lista não
 * vier, a tela usa o id e continua funcionando, sem alerta global. Só a sessão vencida sobe para quem
 * chamou, para a pessoa voltar à tela de entrada.
 */
export function useColegas(
  listar: () => Promise<ColegaDto[]>,
  precisa: boolean,
  aoSessaoExpirar: (erro: unknown) => void,
) {
  const [colegas, setColegas] = useState<ColegaDto[]>([]);
  const [indisponiveis, setIndisponiveis] = useState(false);
  useEffect(() => {
    if (!precisa) return;
    let ativo = true;
    listar().then(
      (lista) => {
        if (!ativo) return;
        setColegas(lista);
        setIndisponiveis(false);
      },
      (erro: unknown) => {
        if (!ativo) return;
        setIndisponiveis(true);
        if (sessaoExpirou(erro)) aoSessaoExpirar(erro);
      },
    );
    return () => {
      ativo = false;
    };
  }, [precisa, listar, aoSessaoExpirar]);
  return { colegas, indisponiveis };
}
