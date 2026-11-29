import type { AtendimentoSemCarDto } from '@produdoc/contratos';

const PAPEL = { tem: 'disse que tem', 'nao-tem': 'disse que não tem', 'nao-sabe': 'não soube' };
const RELACAO = {
  propria: 'própria',
  posse: 'posse',
  arrendada: 'arrendada',
  assentamento: 'assentamento ou uso coletivo',
};
const PENDENCIA: Record<AtendimentoSemCarDto['pendencias'][number], string> = {
  'orientacao-especifica': 'Confirmar quem deve fazer a inscrição',
  'documento-da-terra': 'Orientar sobre o documento da terra',
  mapa: 'Orientar sobre a identificação da área (mapa)',
  identificacao: 'Documento de identificação',
  conferencia: 'Conferir os documentos relatados',
};

function situacao(a: AtendimentoSemCarDto): string {
  if (a.encerramento === 'cadastro-existente') {
    return 'Pode já existir um cadastro: recuperar a referência antes de nova inscrição.';
  }
  if (a.encerramento === 'outra-uf') return 'Propriedade fora de Mato Grosso.';
  if (a.etapa === 'concluido') return 'Plano confirmado pela família. CAR continua pendente.';
  return a.pausado ? 'Roteiro pausado.' : 'Conversa em andamento.';
}

/** O que a família relatou no roteiro de quem não tem CAR (#96). Nada aqui foi conferido. */
export function AtendimentoSemCar({ atendimento: a }: { atendimento: AtendimentoSemCarDto }) {
  const linhas: [string, string | undefined][] = [
    ['Imóvel', a.imovel],
    ['CAR', a.semCarRelatado ? 'a família disse que não tem' : undefined],
    ['Relação com a terra', a.relacao && RELACAO[a.relacao]],
    [
      'Documento da terra',
      a.documentoDaTerra &&
        `${PAPEL[a.documentoDaTerra]}${a.nomeDoDocumento ? ` (${a.nomeDoDocumento})` : ''}`,
    ],
    ['Mapa ou planta', a.mapa && PAPEL[a.mapa]],
    ['Identificação', a.identificacao && PAPEL[a.identificacao]],
    ['CPF', a.cpfRecusado ? 'não quis informar' : undefined],
  ];
  return (
    <section aria-label="Atendimento sem CAR">
      <h3 className="mt-0">Atendimento sem CAR (relato da família)</h3>
      <p>{situacao(a)}</p>
      <dl>
        {linhas.map(
          ([nome, valor]) =>
            valor && (
              <div key={nome}>
                <dt className="font-medium">{nome}</dt>
                <dd>{valor}</dd>
              </div>
            ),
        )}
      </dl>
      {a.pendencias.length > 0 && (
        <>
          <h4>Pendências</h4>
          <ul>
            {a.pendencias.map((p) => (
              <li key={p}>{PENDENCIA[p]}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
