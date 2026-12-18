import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface CalendarIndicator {
  id: string;
  color: string;
  label: string;
  count?: number;
}

interface StandardMonthCalendarProps {
  year: number;
  month: number;
  onMonthChange: (year: number, month: number) => void;
  onDayClick?: (date: string) => void;
  selectedDate?: string | null;
  rangeStart?: string | null;
  rangeEnd?: string | null;
  getIndicators?: (date: string) => CalendarIndicator[];
  legend?: CalendarIndicator[];
  subtitle?: string;
  compact?: boolean;
  showTodayButton?: boolean;
  className?: string;
}

const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const dateToIso = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function StandardMonthCalendar({
  year,
  month,
  onMonthChange,
  onDayClick,
  selectedDate,
  rangeStart,
  rangeEnd,
  getIndicators = () => [],
  legend = [],
  subtitle,
  compact = false,
  showTodayButton = true,
  className = '',
}: StandardMonthCalendarProps) {
  const today = dateToIso(new Date());
  const firstWeekDay = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const monthLabel = new Date(year, month, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekDay }, () => null),
    ...Array.from({ length: totalDays }, (_, index) => index + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const navigate = (direction: -1 | 1) => {
    const next = new Date(year, month + direction, 1);
    onMonthChange(next.getFullYear(), next.getMonth());
  };

  const goToday = () => {
    const now = new Date();
    onMonthChange(now.getFullYear(), now.getMonth());
    onDayClick?.(today);
  };

  return (
    <div className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      <div className={`flex items-center justify-between border-b border-slate-100 bg-slate-50/60 ${compact ? 'px-3 py-2.5' : 'px-4 py-3.5'}`}>
        <div className="min-w-0">
          <h3 className={`${compact ? 'text-xs' : 'text-sm'} truncate font-bold capitalize text-slate-800`}>{monthLabel}</h3>
          {subtitle && <p className="mt-0.5 truncate text-[10px] font-medium text-slate-400">{subtitle}</p>}
        </div>
        <div className="ml-3 flex shrink-0 items-center gap-1">
          <button type="button" onClick={() => navigate(-1)} aria-label="Mês anterior" className="rounded-lg border border-transparent p-1.5 text-slate-500 transition hover:border-slate-200 hover:bg-white hover:text-blue-600 hover:shadow-sm"><ChevronLeft size={compact ? 16 : 18} /></button>
          {showTodayButton && <button type="button" onClick={goToday} className="rounded-lg px-2.5 py-1.5 text-[10px] font-bold text-blue-600 transition hover:bg-blue-50">Hoje</button>}
          <button type="button" onClick={() => navigate(1)} aria-label="Próximo mês" className="rounded-lg border border-transparent p-1.5 text-slate-500 transition hover:border-slate-200 hover:bg-white hover:text-blue-600 hover:shadow-sm"><ChevronRight size={compact ? 16 : 18} /></button>
        </div>
      </div>

      <div className={compact ? 'p-3' : 'p-4'}>
        <div className="grid grid-cols-7 border-b border-slate-100 pb-2">
          {weekDays.map(day => <div key={day} className={`${compact ? 'text-[9px]' : 'text-[10px]'} text-center font-bold text-slate-400`}>{compact ? day.slice(0, 1) : day}</div>)}
        </div>
        <div className={`mt-2 grid grid-cols-7 ${compact ? 'gap-0.5' : 'gap-1.5'}`}>
          {cells.map((day, index) => {
            if (!day) return <div key={`empty-${index}`} className={compact ? 'h-8' : 'min-h-14'} />;
            const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const indicators = getIndicators(iso);
            const selected = selectedDate === iso || rangeStart === iso || rangeEnd === iso;
            const inRange = Boolean(rangeStart && rangeEnd && iso > rangeStart && iso < rangeEnd);
            const isToday = iso === today;

            return (
              <button
                key={iso}
                type="button"
                onClick={() => onDayClick?.(iso)}
                aria-label={`${day} de ${monthLabel}${indicators.length ? `, ${indicators.map(item => item.label).join(', ')}` : ''}`}
                className={`group relative flex flex-col items-center justify-center rounded-lg border text-center transition ${compact ? 'h-8' : 'min-h-14 py-1.5'} ${selected ? 'z-10 border-blue-600 bg-blue-600 text-white shadow-md shadow-blue-200' : inRange ? 'border-blue-100 bg-blue-50 text-blue-700' : indicators.length ? 'border-slate-100 bg-slate-50 text-slate-700 hover:border-blue-200 hover:bg-blue-50/50' : 'border-transparent text-slate-600 hover:bg-slate-50'} ${isToday && !selected ? 'ring-1 ring-inset ring-blue-300 text-blue-700' : ''}`}
              >
                <span className={`${compact ? 'text-[10px]' : 'text-sm'} font-bold`}>{day}</span>
                {indicators.length > 0 && (
                  <span className={`mt-1 flex items-center justify-center ${compact ? 'gap-0.5' : 'gap-1'}`}>
                    {indicators.slice(0, compact ? 3 : 4).map(indicator => indicator.count && !compact ? (
                      <span key={indicator.id} title={indicator.label} className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[8px] font-extrabold text-white ${selected ? 'bg-white/25' : indicator.color}`}>{indicator.count}</span>
                    ) : (
                      <span key={indicator.id} title={indicator.label} className={`rounded-full ${compact ? 'h-1 w-1' : 'h-1.5 w-1.5'} ${selected ? 'bg-white' : indicator.color}`} />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {legend.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 bg-slate-50/70 px-4 py-3">
          {legend.map(item => <div key={item.id} className="flex items-center gap-1.5 text-[9px] font-semibold text-slate-500"><span className={`h-2 w-2 rounded-full ${item.color}`} />{item.label}</div>)}
        </div>
      )}
    </div>
  );
}
