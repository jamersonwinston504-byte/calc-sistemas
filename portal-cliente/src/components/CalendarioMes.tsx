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
      <div className="grid grid-cols-7 mb-2 border-b border-slate-100 pb-2">
        {DIAS_SEMANA.map(d => (
          <div key={d} className="text-center text-xs font-semibold text-slate-400 py-1">
            {d}
          </div>
        ))}
      </div>

      {/* Células */}
      <div className="grid grid-cols-7 gap-2">
        {cells.map((dia, idx) => {
          if (!dia) return <div key={idx} />;

          const tributosDia = porDia[dia] || [];
          const isHoje = ano === hojeAno && mes === hojesMes && dia === hojesDia;
          const isSelecionado = diaSelecionado === dia;
          const temTributo = tributosDia.length > 0;

          // Dots logic based on user's semáforo
          const dotsColors: string[] = [];
          const statuses = new Set(tributosDia.map(t => resolverStatusPortal(t)));
          
          if (statuses.has('aguardando')) dotsColors.push('bg-rose-500');
          if (statuses.has('processamento')) dotsColors.push('bg-amber-400');
          if (statuses.has('disponivel')) dotsColors.push('bg-emerald-500');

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
              className={`relative flex flex-col items-center justify-center aspect-square rounded-md text-[10px] font-bold transition-all ${cellStyle} ${temTributo ? 'cursor-pointer' : 'cursor-default'}`}
              disabled={!temTributo && !isHoje}
            >
              <span>{dia}</span>
              {/* Dots de status */}
              {dotsColors.length > 0 && (
                <div className="absolute bottom-1 flex items-center gap-0.5">
                  {dotsColors.map((color, i) => (
                    <span key={i} className={`w-1 h-1 rounded-full ${color} shadow-sm`} />
                  ))}
                </div>
              )}
              {isHoje && !isSelecionado && (
                <div className="absolute top-1 right-1 w-1 h-1 bg-white rounded-full shadow-sm" />
              )}
            </button>
          );
        })}
      </div>

      {/* Legenda Customizada */}
      <div className="flex items-center gap-6 mt-8 justify-center flex-wrap pt-6 border-t border-slate-50">
        {[
          { cor: 'bg-rose-500', label: 'COM VOCÊ' },
          { cor: 'bg-amber-400', label: 'NO ESCRITÓRIO' },
          { cor: 'bg-emerald-500', label: 'DISPONÍVEL' },
          { cor: 'bg-blue-600', label: 'HOJE' },
        ].map(({ cor, label }) => (
          <div key={label} className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${cor}`} />
            <span className="text-[11px] text-slate-400 font-semibold">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
