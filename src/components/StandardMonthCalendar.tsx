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
  const rawMonthLabel = new Date(year, month, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const monthLabel = rawMonthLabel ? rawMonthLabel.charAt(0).toUpperCase() + rawMonthLabel.slice(1) : '';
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
    <div className={`m3-card overflow-hidden ${className}`}>
      <div className={`flex items-center justify-between border-b border-[#eef2f6] bg-[var(--m3-surface-lowest)] ${compact ? 'px-3.5 py-3' : 'px-4 py-3.5'}`}>
        <div className="min-w-0">
          <h3 className={`${compact ? 'text-xs' : 'text-sm'} truncate font-semibold text-[var(--m3-on-surface)]`}>{monthLabel}</h3>
          {subtitle && <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--m3-on-surface-variant)]">{subtitle}</p>}
        </div>
        <div className="ml-3 flex shrink-0 items-center gap-1">
          <button type="button" onClick={() => navigate(-1)} aria-label="Mês anterior" className="rounded-full p-1.5 text-[var(--m3-on-surface-variant)] transition hover:bg-[var(--m3-surface-low)] hover:text-[var(--m3-on-surface)]"><ChevronLeft size={compact ? 16 : 18} /></button>
          {showTodayButton && <button type="button" onClick={goToday} className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--m3-primary)] transition hover:bg-[var(--m3-primary-container)]/60">Hoje</button>}
          <button type="button" onClick={() => navigate(1)} aria-label="Próximo mês" className="rounded-full p-1.5 text-[var(--m3-on-surface-variant)] transition hover:bg-[var(--m3-surface-low)] hover:text-[var(--m3-on-surface)]"><ChevronRight size={compact ? 16 : 18} /></button>
        </div>
      </div>

      <div className={compact ? 'p-3.5' : 'p-4'}>
        <div className="grid grid-cols-7 border-b border-[#eef2f6] pb-2">
          {weekDays.map(day => <div key={day} className={`${compact ? 'text-[10px]' : 'text-[11px]'} text-center font-medium text-[var(--m3-on-surface-variant)]`}>{compact ? day.slice(0, 1) : day}</div>)}
        </div>
        <div className={`mt-2 grid grid-cols-7 ${compact ? 'gap-1' : 'gap-1.5'}`}>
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
                className={`group relative flex flex-col items-center justify-center rounded-xl border text-center transition ${compact ? 'h-8 rounded-full' : 'min-h-14 py-1.5'} ${selected ? 'z-10 border-[var(--m3-primary)] bg-[var(--m3-primary)] text-white' : inRange ? 'border-[var(--m3-primary-container)] bg-[var(--m3-primary-container)]/60 text-[var(--m3-on-primary-container)]' : indicators.length ? 'border-transparent bg-[var(--m3-surface-low)]/70 text-[var(--m3-on-surface)] hover:bg-[var(--m3-primary-container)]/40' : 'border-transparent text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-low)]'} ${isToday && !selected ? 'ring-1 ring-inset ring-[var(--m3-primary)]/40 text-[var(--m3-primary)] font-semibold' : ''}`}
              >
                <span className={`${compact ? 'text-[11px]' : 'text-sm'} font-semibold tabular-nums`}>{day}</span>
                {indicators.length > 0 && (
                  <span className={`mt-0.5 flex items-center justify-center ${compact ? 'gap-0.5' : 'gap-1'}`}>
                    {indicators.slice(0, compact ? 3 : 4).map(indicator => indicator.count && !compact ? (
                      <span key={indicator.id} title={indicator.label} className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white tabular-nums ${selected ? 'bg-white/25' : indicator.color}`}>{indicator.count}</span>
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
