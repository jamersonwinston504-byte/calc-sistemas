import type { TributoCalendario } from '../types';

interface CalendarioMesProps {
  ano: number;
  mes: number; // 1-12
  tributos: TributoCalendario[];
  onDiaClick?: (dia: number) => void;
  diaSelecionado?: number | null;
}

function resolverStatusPortal(t: any): 'disponivel' | 'processamento' | 'aguardando' {
  if (t.status === 'concluido') return 'disponivel';
  if (t.status === 'aguardando_cliente' || t.aguardandoCliente) return 'aguardando';
  return 'processamento';
}

const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const STATUS_CONFIG = {
  aguardando: {
    label: 'Com você',
    descricao: 'aguardando sua ação',
    dot: 'bg-[var(--m3-error)]',
    pill: 'bg-[var(--m3-error-container)] text-[var(--m3-error)]',
  },
  processamento: {
    label: 'No escritório',
    descricao: 'em processamento no escritório',
    dot: 'bg-[#E37400]',
    pill: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]',
  },
  disponivel: {
    label: 'Disponível',
    descricao: 'com documento disponível',
    dot: 'bg-[var(--m3-success)]',
    pill: 'bg-[var(--m3-success-container)] text-[var(--m3-success)]',
  },
} as const;

export default function CalendarioMes({ ano, mes, tributos, onDiaClick, diaSelecionado }: CalendarioMesProps) {
  const primeiroDia = new Date(ano, mes - 1, 1).getDay();
  const ultimoDia = new Date(ano, mes, 0).getDate();

  const porDia: Record<number, TributoCalendario[]> = {};
  tributos.forEach(t => {
    if (!t.dataVencimento) return;
    const [y, m, d] = t.dataVencimento.split('-').map(Number);
    if (y === ano && m === mes) {
      porDia[d] = [...(porDia[d] || []), t];
    }
  });

  const hoje = new Date();
  const hojeAno = hoje.getFullYear();
  const hojesMes = hoje.getMonth() + 1;
  const hojesDia = hoje.getDate();

  const cells: (number | null)[] = [
    ...Array(primeiroDia).fill(null),
    ...Array.from({ length: ultimoDia }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className="select-none font-sans">
      <div className="grid grid-cols-7 mb-2 border-b border-[#eef2f6] pb-2.5">
        {DIAS_SEMANA.map(d => (
          <div key={d} className="text-center text-xs font-medium text-[#747775] py-1">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((dia, idx) => {
          if (!dia) return <div key={idx} />;

          const tributosDia = porDia[dia] || [];
          const isHoje = ano === hojeAno && mes === hojesMes && dia === hojesDia;
          const isSelecionado = diaSelecionado === dia;
          const temTributo = tributosDia.length > 0;

          const indicadores = (Object.keys(STATUS_CONFIG) as Array<keyof typeof STATUS_CONFIG>)
            .map(status => ({
              status,
              quantidade: tributosDia.filter(t => resolverStatusPortal(t) === status).length,
              ...STATUS_CONFIG[status],
            }))
            .filter(item => item.quantidade > 0);
          const resumoDia = indicadores
            .map(item => `${item.quantidade} ${item.descricao}`)
            .join(' · ');

          let cellStyle = 'text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)]';
          if (isSelecionado) {
            cellStyle = 'bg-[var(--m3-primary)] text-white shadow-sm';
          } else if (isHoje) {
            cellStyle = 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] font-bold ring-1 ring-[var(--m3-primary)]/30';
          } else if (temTributo) {
            cellStyle = 'bg-[var(--m3-surface)] hover:bg-[var(--m3-surface-low)] text-[var(--m3-on-surface)] font-semibold';
          }

          return (
            <button
              key={idx}
              type="button"
              onClick={() => onDiaClick?.(dia)}
              title={resumoDia || undefined}
              aria-label={resumoDia ? `Dia ${dia}: ${resumoDia}` : `Dia ${dia}`}
              className={`relative flex min-h-14 sm:min-h-[66px] flex-col items-center justify-start pt-2 rounded-2xl text-sm tabular-nums transition-colors ${cellStyle} ${temTributo ? 'cursor-pointer' : 'cursor-default'}`}
              disabled={!temTributo && !isHoje}
            >
              <span>{dia}</span>
              {indicadores.length > 0 && (
                <div className="mt-1 flex items-center justify-center gap-1 flex-wrap px-1">
                  {indicadores.map(item => (
                    <span
                      key={item.status}
                      className={`inline-flex min-w-4 items-center justify-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                        isSelecionado ? 'bg-white/20 text-white' : item.pill
                      }`}
                      title={`${item.quantidade} ${item.descricao}`}
                    >
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${isSelecionado ? 'bg-white' : item.dot}`} />
                      {item.quantidade}
                    </span>
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Legenda limpa M3 */}
      <div className="grid grid-cols-2 gap-2.5 mt-5 pt-4 border-t border-[#eef2f6] sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-5 sm:gap-y-2">
        {[
          { cor: 'bg-[var(--m3-error)]', label: 'Com você' },
          { cor: 'bg-[#E37400]', label: 'No escritório' },
          { cor: 'bg-[var(--m3-success)]', label: 'Disponível' },
          { cor: 'bg-[var(--m3-primary)]', label: 'Hoje' },
        ].map(({ cor, label }) => (
          <div key={label} className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 shrink-0 rounded-full ${cor}`} />
            <span className="text-xs font-medium text-[var(--m3-on-surface-variant)]">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
