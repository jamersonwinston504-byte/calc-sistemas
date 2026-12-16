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
    dot: 'bg-rose-500',
    pill: 'bg-rose-50 text-rose-700 border-rose-100',
  },
  processamento: {
    label: 'No escritório',
    descricao: 'em processamento no escritório',
    dot: 'bg-amber-400',
    pill: 'bg-amber-50 text-amber-700 border-amber-100',
  },
  disponivel: {
    label: 'Disponível',
    descricao: 'com documento disponível',
    dot: 'bg-emerald-500',
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  },
} as const;

export default function CalendarioMes({ ano, mes, tributos, onDiaClick, diaSelecionado }: CalendarioMesProps) {
  const primeiroDia = new Date(ano, mes - 1, 1).getDay();
  const ultimoDia = new Date(ano, mes, 0).getDate();

  // Agrupa tributos por dia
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
      {/* Cabeçalho dias da semana */}
      <div className="grid grid-cols-7 mb-3 border-b border-slate-100 pb-3">
        {DIAS_SEMANA.map(d => (
          <div key={d} className="text-center text-xs sm:text-sm font-bold text-slate-500 py-1">
            {d}
          </div>
        ))}
      </div>

      {/* Células */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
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
            .join(' • ');

          let cellStyle = 'hover:bg-slate-50 text-slate-700';
          if (isHoje && !isSelecionado) {
            cellStyle = 'bg-blue-600 text-white shadow-lg shadow-blue-500/30';
          } else if (isSelecionado) {
            cellStyle = 'bg-slate-900 text-white shadow-xl scale-110 z-10';
          } else if (temTributo) {
             cellStyle = 'bg-slate-50/50 hover:bg-slate-100 text-slate-900 font-bold';
          }

          return (
            <button
              key={idx}
              onClick={() => onDiaClick?.(dia)}
              title={resumoDia || undefined}
              aria-label={resumoDia ? `Dia ${dia}: ${resumoDia}` : `Dia ${dia}`}
              className={`relative flex min-h-14 sm:min-h-[76px] flex-col items-center justify-center rounded-lg text-sm sm:text-lg font-extrabold transition-all ${cellStyle} ${temTributo ? 'cursor-pointer' : 'cursor-default'}`}
              disabled={!temTributo && !isHoje}
            >
              <span>{dia}</span>
              {indicadores.length > 0 && (
                <div className="absolute bottom-1.5 sm:bottom-2 flex items-center justify-center gap-1">
                  {indicadores.map(item => (
                    <span
                      key={item.status}
                      className={`inline-flex min-w-5 items-center justify-center gap-1 rounded-full border px-1 py-0.5 text-[9px] sm:min-w-6 sm:px-1.5 sm:text-[10px] font-extrabold leading-none ${item.pill}`}
                      title={`${item.quantidade} ${item.descricao}`}
                    >
                      <span className={`h-2 w-2 shrink-0 rounded-full ${item.dot}`} />
                      {item.quantidade}
                    </span>
                  ))}
                </div>
              )}
              {isHoje && !isSelecionado && (
                <div className="absolute top-2 right-2 w-2 h-2 bg-white rounded-full shadow-sm" />
              )}
            </button>
          );
        })}
      </div>

      {/* Legenda Customizada */}
      <div className="grid grid-cols-2 gap-3 mt-7 pt-5 border-t border-slate-100 sm:flex sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-6 sm:gap-y-3">
        {[
          { cor: 'bg-rose-500', label: 'Com você', descricao: 'Ação necessária' },
          { cor: 'bg-amber-400', label: 'No escritório', descricao: 'Em processamento' },
          { cor: 'bg-emerald-500', label: 'Disponível', descricao: 'Documento liberado' },
          { cor: 'bg-blue-600', label: 'Hoje', descricao: 'Data atual' },
        ].map(({ cor, label, descricao }) => (
          <div key={label} className="flex items-center gap-2.5">
            <span className={`w-3 h-3 shrink-0 rounded-full ${cor} shadow-sm`} />
            <span className="leading-tight">
              <span className="block text-xs font-bold text-slate-700">{label}</span>
              <span className="block text-[10px] font-medium text-slate-400">{descricao}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
