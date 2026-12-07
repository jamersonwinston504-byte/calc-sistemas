import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  AlertCircle,
  AlertTriangle,
  User,
  Building2,
  ExternalLink
} from 'lucide-react';
import { Obrigacao, Cliente } from '../types';

interface DashboardCalendarProps {
  obrigacoes: Obrigacao[];
  clientes: Cliente[];
  onObrigacaoClick?: (obrigacao: Obrigacao) => void;
}

export function DashboardCalendar({ obrigacoes, clientes, onObrigacaoClick }: DashboardCalendarProps) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [filterStatus, setFilterStatus] = useState<'todos' | 'pendentes' | 'concluidos' | 'atrasados'>('todos');
  const [viewPeriod, setViewPeriod] = useState<'dia' | 'semana' | 'mes' | 'ano' | 'periodo'>('dia');
  const [rangeStart, setRangeStart] = useState<Date | null>(null);
  const [rangeEnd, setRangeEnd] = useState<Date | null>(null);

  const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const firstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();

  const handlePrevMonth = () => {
    const nextDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
    setCurrentDate(nextDate);
    setSelectedDate(nextDate);
  };

  const handleNextMonth = () => {
    const nextDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1);
    setCurrentDate(nextDate);
    setSelectedDate(nextDate);
  };

  const monthYearLabel = currentDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' });

  // Agrupar obrigações por data para os indicadores
  const obrigacoesByDate = useMemo(() => {
    const acc: Record<string, Obrigacao[]> = {};
    obrigacoes.forEach(obrigacao => {
      if (obrigacao.dataVencimento) {
        const dateKey = obrigacao.dataVencimento; // YYYY-MM-DD
        if (!acc[dateKey]) acc[dateKey] = [];
        acc[dateKey].push(obrigacao);
      }
    });
    return acc;
  }, [obrigacoes]);

  const calendarDays = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const days = daysInMonth(year, month);
    const startDay = firstDayOfMonth(year, month);
    
    const result = [];
    // Padding for first day
    for (let i = 0; i < startDay; i++) {
      result.push(null);
    }
    for (let i = 1; i <= days; i++) {
      result.push(new Date(year, month, i));
    }
    return result;
  }, [currentDate]);

  const formatDate = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const selectedDateKey = formatDate(selectedDate);

  const filteredObrigacoesForView = useMemo(() => {
    let baseObrigacoes = obrigacoes;
    
    // Se o filtro global de status for 'atrasados', ignoramos a trava de data para mostrar tudo que está vencido
    if (filterStatus === 'atrasados') {
       return obrigacoes.filter(t => {
         if (t.status === 'concluido' || !t.dataVencimento) return false;
         const venc = new Date(t.dataVencimento + 'T23:59:59');
         if (isNaN(venc.getTime())) return false;
         return venc < new Date();
       });
    }

    if (viewPeriod === 'dia') {
      const isToday = selectedDateKey === formatDate(new Date());
      baseObrigacoes = obrigacoes.filter(t => {
        const isSelectedDay = t.dataVencimento === selectedDateKey;
        const isOverdue = t.status !== 'concluido' && t.dataVencimento && t.dataVencimento < selectedDateKey;
        
        // Se for hoje, mostrar as de hoje + atrasadas
        if (isToday) return isSelectedDay || isOverdue;
        return isSelectedDay;
      });
    } else if (viewPeriod === 'semana') {
      // Filtrar por semana da data selecionada
      const start = new Date(selectedDate);
      start.setDate(selectedDate.getDate() - selectedDate.getDay());
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      
      baseObrigacoes = obrigacoes.filter(t => {
        if (!t.dataVencimento) return false;
        const d = t.dataVencimento;
        return d >= formatDate(start) && d <= formatDate(end);
      });
    } else if (viewPeriod === 'mes') {
      // Filtrar por mês da data selecionada ou currentDate do mês visível
      const year = currentDate.getFullYear();
      const month = currentDate.getMonth();
      const firstDay = formatDate(new Date(year, month, 1));
      const lastDay = formatDate(new Date(year, month + 1, 0));
      
      baseObrigacoes = obrigacoes.filter(t => {
        if (!t.dataVencimento) return false;
        return t.dataVencimento >= firstDay && t.dataVencimento <= lastDay;
      });
    } else if (viewPeriod === 'ano') {
      const year = currentDate.getFullYear();
      const firstDay = formatDate(new Date(year, 0, 1));
      const lastDay = formatDate(new Date(year, 11, 31));

      baseObrigacoes = obrigacoes.filter(t => {
        if (!t.dataVencimento) return false;
        return t.dataVencimento >= firstDay && t.dataVencimento <= lastDay;
      });
    } else if (viewPeriod === 'periodo' && rangeStart) {
      const startObj = rangeEnd ? (rangeStart < rangeEnd ? rangeStart : rangeEnd) : rangeStart;
      const endObj = rangeEnd ? (rangeStart > rangeEnd ? rangeStart : rangeEnd) : rangeStart;
      
      const start = formatDate(startObj);
      const end = formatDate(endObj);
      
      baseObrigacoes = obrigacoes.filter(t => {
        if (!t.dataVencimento) return false;
        return t.dataVencimento >= start && t.dataVencimento <= end;
      });
    }

    return baseObrigacoes.filter(t => {
      if (filterStatus === 'todos') return true;
      if (filterStatus === 'concluidos') return t.status === 'concluido';
      if (filterStatus === 'pendentes') return t.status !== 'concluido';
      return true;
    });
  }, [obrigacoes, selectedDateKey, filterStatus, viewPeriod, selectedDate, currentDate, rangeStart, rangeEnd]);

  const getDayStatus = (date: Date) => {
    const key = formatDate(date);
    const dayObrigacoes = obrigacoesByDate[key] || [];
    if (dayObrigacoes.length === 0) return null;

    const hasUrgent = dayObrigacoes.some(t => t.prioridade === 'critico' || t.prioridade === 'alta');
    const allDone = dayObrigacoes.every(t => t.status === 'concluido');
    const hasDelayed = dayObrigacoes.some(t => {
      if (t.status === 'concluido' || !t.dataVencimento) return false;
      const venc = new Date(t.dataVencimento + 'T23:59:59');
      if (isNaN(venc.getTime())) return false;
      return venc < new Date();
    });

    if (hasDelayed) return 'delayed';
    if (allDone) return 'done';
    if (hasUrgent) return 'urgent';
    return 'pending';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full min-w-0">
      {/* Calendário (1/3) */}
      <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-3">
            <div>
              <h3 className="font-semibold text-slate-800 capitalize">{monthYearLabel}</h3>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={handlePrevMonth}
              className="p-2 hover:bg-white hover:shadow-sm rounded-lg text-slate-600 transition-all border border-transparent hover:border-slate-200"
            >
              <ChevronLeft size={20} />
            </button>
            <button 
              onClick={() => {
                setCurrentDate(new Date());
                setSelectedDate(new Date());
              }}
              className="px-3 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
            >
              Hoje
            </button>
            <button 
              onClick={handleNextMonth}
              className="p-2 hover:bg-white hover:shadow-sm rounded-lg text-slate-600 transition-all border border-transparent hover:border-slate-200"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>

        <div className="flex-1 p-2 sm:p-4">
          <div className="grid grid-cols-7 mb-1">
            {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(d => (
              <div key={d} className="text-center text-[9px] font-bold text-slate-400 uppercase py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {calendarDays.map((date, idx) => {
              if (!date) return <div key={`empty-${idx}`} className="aspect-square" />;
              
              const isSelected = formatDate(date) === selectedDateKey;
              const isToday = formatDate(date) === formatDate(new Date());
              const status = getDayStatus(date);
              
              const isInRange = () => {
                if (!rangeStart) return false;
                const start = rangeStart.getTime();
                const end = rangeEnd ? rangeEnd.getTime() : start;
                const current = date.getTime();
                const min = Math.min(start, end);
                const max = Math.max(start, end);
                return current >= min && current <= max;
              };
              
              const isRangeBoundary = () => {
                if (!rangeStart || !rangeEnd) return false;
                return date.getTime() === rangeStart.getTime() || date.getTime() === rangeEnd.getTime();
              };
              
              return (
                <button
                  key={idx}
                  onClick={() => {
                    if (viewPeriod === 'periodo') {
                      // Normalizar para meia-noite para comparação de data pura
                      const normalizedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
                      if (!rangeStart || (rangeStart && rangeEnd)) {
                        setRangeStart(normalizedDate);
                        setRangeEnd(null);
                        setSelectedDate(normalizedDate);
                      } else {
                        setRangeEnd(normalizedDate);
                        setSelectedDate(normalizedDate);
                      }
                    } else {
                      setSelectedDate(date);
                    }
                  }}
                  className={`
                    aspect-square rounded-xl flex flex-col items-center justify-center relative transition-all group
                    ${isSelected ? 'bg-blue-600 text-white shadow-lg shadow-blue-200 scale-105 z-10' : 'hover:bg-slate-50 text-slate-700'}
                    ${isToday && !isSelected ? 'border-2 border-blue-100' : ''}
                    ${viewPeriod === 'periodo' && isInRange() && !isSelected ? 'bg-blue-50 text-blue-700' : ''}
                    ${viewPeriod === 'periodo' && isRangeBoundary() && !isSelected ? 'ring-2 ring-blue-200 ring-inset' : ''}
                  `}
                >
                  <span className={`text-sm font-semibold ${isSelected ? 'text-white' : isToday ? 'text-blue-600' : ''}`}>
                    {date.getDate()}
                  </span>
                  
                  {status && (
                    <div className="absolute bottom-1.5 flex gap-0.5">
                      {status === 'delayed' && <div className={`w-1 h-1 rounded-full ${isSelected ? 'bg-white' : 'bg-rose-500 animate-pulse'}`} />}
                      {status === 'urgent' && <div className={`w-1 h-1 rounded-full ${isSelected ? 'bg-white' : 'bg-amber-500'}`} />}
                      {status === 'pending' && <div className={`w-1 h-1 rounded-full ${isSelected ? 'bg-white' : 'bg-blue-400'}`} />}
                      {status === 'done' && <div className={`w-1 h-1 rounded-full ${isSelected ? 'bg-white' : 'bg-emerald-400'}`} />}
                    </div>
                  )}

                  {!isSelected && status && (
                    <div className="absolute inset-0 rounded-xl ring-1 ring-inset ring-slate-100 group-hover:ring-slate-200 transition-all" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[9px] font-medium text-slate-500">
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-rose-500" /> Atrasado
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-amber-500" /> Urgente
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-blue-400" /> Pendente
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-emerald-400" /> Concluído
          </div>
        </div>
      </div>

      {/* Painel Lateral (2/3) */}
      <div className="lg:col-span-8 flex flex-col gap-4 h-[500px] lg:h-auto min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 min-w-0">
            <div>
              <h4 className="font-bold text-slate-800 flex items-center gap-2">
                Obrigações {
                  viewPeriod === 'dia' ? 'do Dia' :
                  viewPeriod === 'semana' ? 'da Semana' :
                  viewPeriod === 'mes' ? 'do Mês' :
                  viewPeriod === 'ano' ? 'do Ano' :
                  'do Período'
                }
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] text-slate-500">
                  {filteredObrigacoesForView.length}
                </span>
              </h4>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {viewPeriod === 'dia' 
                  ? selectedDate.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
                  : viewPeriod === 'semana'
                  ? 'Filtro por período semanal'
                  : viewPeriod === 'mes'
                  ? `Mês de ${currentDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' })}`
                  : viewPeriod === 'ano'
                  ? `Ano de ${currentDate.getFullYear()}`
                  : rangeStart && rangeEnd 
                  ? `De ${rangeStart.toLocaleDateString('pt-BR')} até ${rangeEnd.toLocaleDateString('pt-BR')}`
                  : 'Selecione o período no calendário'
                }
              </p>
            </div>

            <div className="w-full sm:w-auto overflow-x-auto">
              <div className="inline-flex min-w-max items-center bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setViewPeriod('dia')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all ${viewPeriod === 'dia' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Dia
              </button>
              <button
                onClick={() => setViewPeriod('semana')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all ${viewPeriod === 'semana' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Semana
              </button>
              <button
                onClick={() => setViewPeriod('mes')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all ${viewPeriod === 'mes' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Mês
              </button>
              <button
                onClick={() => setViewPeriod('ano')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all ${viewPeriod === 'ano' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Ano
              </button>
              <button
                onClick={() => setViewPeriod('periodo')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all ${viewPeriod === 'periodo' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Período
              </button>
              </div>
            </div>
          </div>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as any)}
            className="w-full sm:w-auto text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-1.5 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
          >
            <option value="todos">Todas Obrigações</option>
            <option value="pendentes">Pendentes</option>
            <option value="atrasados">Em Atraso</option>
            <option value="concluidos">Concluídas</option>
          </select>
        </div>

        <div className="flex-1 overflow-y-auto pr-1 space-y-3 custom-scrollbar">
          {filteredObrigacoesForView.length > 0 ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              {filteredObrigacoesForView.map(obrigacao => {
              const cliente = clientes.find(c => c.id === obrigacao.clienteId);
              const isDelayed = obrigacao.status !== 'concluido' && new Date(obrigacao.dataVencimento + 'T23:59:59') < new Date();
              
              return (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  key={obrigacao.id}
                  onClick={() => onObrigacaoClick?.(obrigacao)}
                  className="bg-white p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:shadow-md transition-all cursor-pointer group"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className={`
                          px-2 py-0.5 rounded text-[10px] font-bold uppercase
                          ${obrigacao.prioridade === 'critico' ? 'bg-rose-50 text-rose-600' : 
                            obrigacao.prioridade === 'alta' ? 'bg-amber-50 text-amber-600' : 
                            'bg-blue-50 text-blue-600'}
                        `}>
                          {obrigacao.prioridade}
                        </span>
                        {isDelayed && (
                          <span className="flex items-center gap-0.5 text-[10px] font-bold text-rose-600">
                            <AlertCircle size={10} /> ATRASADO
                          </span>
                        )}
                      </div>
                      <h5 className="font-semibold text-slate-800 text-sm mb-1 truncate group-hover:text-blue-600 transition-colors">
                        {obrigacao.titulo}
                      </h5>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Building2 size={12} className="shrink-0" />
                        <span className="truncate">{cliente?.nome_empresa || 'Cliente não definido'}</span>
                      </div>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-2">
                       {obrigacao.status === 'concluido' ? (
                         <div className="w-6 h-6 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
                           <CheckCircle2 size={16} />
                         </div>
                       ) : (
                         <div className="w-6 h-6 rounded-full bg-slate-50 flex items-center justify-center text-slate-400 group-hover:bg-blue-50 group-hover:text-blue-500 transition-colors">
                           <Clock size={16} />
                         </div>
                       )}
                    </div>
                  </div>
                </motion.div>
              );
              })}
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center mt-4 group">
              {obrigacoes.filter(t => t.status !== 'concluido' && t.dataVencimento && t.dataVencimento < selectedDateKey).length > 0 ? (
                <div className="flex flex-col items-center animate-in fade-in zoom-in duration-300">
                  <div className="w-14 h-14 rounded-full bg-rose-50 flex items-center justify-center text-rose-500 mb-4 shadow-sm group-hover:scale-110 transition-transform">
                    <AlertTriangle size={28} />
                  </div>
                  <h5 className="text-sm font-bold text-slate-800">Atenção às Pendências</h5>
                  <p className="text-xs text-slate-500 mt-2 max-w-[240px]">
                    Não há obrigações para hoje, mas existem <span className="text-rose-600 font-bold">{obrigacoes.filter(t => t.status !== 'concluido' && t.dataVencimento && t.dataVencimento < selectedDateKey).length}</span> obrigações atrasadas de datas anteriores.
                  </p>
                  <button 
                    onClick={() => onObrigacaoClick?.({ id: 'OVERDUE_SCROLL' } as any)}
                    className="mt-4 px-4 py-2 bg-rose-600 text-white text-[10px] font-bold rounded-lg hover:bg-rose-700 transition-all shadow-md shadow-rose-200"
                  >
                    RESOLVER PENDÊNCIAS
                  </button>
                </div>
              ) : (
                <>
                  <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center text-slate-300 mb-3 shadow-sm">
                    <CalendarIcon size={24} />
                  </div>
                  <p className="text-sm font-medium text-slate-500">Nenhuma obrigação para este dia</p>
                  <p className="text-xs text-slate-400 mt-1">Selecione outra data no calendário</p>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
