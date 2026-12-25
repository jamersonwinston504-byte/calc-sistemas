import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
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
import StandardMonthCalendar from './StandardMonthCalendar';
import {
  ModoFiltroPeriodoObrigacao,
  lerModoFiltroPeriodoObrigacao,
  salvarModoFiltroPeriodoObrigacao,
  obrigacaoPertenceAoMes,
  obrigacaoPertenceAoAno,
} from '../utils/obrigacaoPeriodo';

interface DashboardCalendarProps {
  obrigacoes: Obrigacao[];
  clientes: Cliente[];
  onObrigacaoClick?: (obrigacao: Obrigacao) => void;
}

export function DashboardCalendar({ obrigacoes, clientes, onObrigacaoClick }: DashboardCalendarProps) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [filterStatus, setFilterStatus] = useState<'todos' | 'pendentes' | 'concluidos' | 'atrasados'>('todos');
  const [modoPeriodo, setModoPeriodo] = useState<ModoFiltroPeriodoObrigacao>(() => lerModoFiltroPeriodoObrigacao());
  const [viewPeriod, setViewPeriod] = useState<'dia' | 'semana' | 'mes' | 'ano' | 'periodo'>(() =>
    lerModoFiltroPeriodoObrigacao() === 'competencia' ? 'mes' : 'dia',
  );
  const [rangeStart, setRangeStart] = useState<Date | null>(null);
  const [rangeEnd, setRangeEnd] = useState<Date | null>(null);

  const alterarModoPeriodo = (novoModo: ModoFiltroPeriodoObrigacao) => {
    setModoPeriodo(novoModo);
    salvarModoFiltroPeriodoObrigacao(novoModo);
    if (novoModo === 'competencia' && viewPeriod !== 'mes' && viewPeriod !== 'ano') {
      setViewPeriod('mes');
    }
  };

  const alterarViewPeriod = (novoPeriodo: 'dia' | 'semana' | 'mes' | 'ano' | 'periodo') => {
    setViewPeriod(novoPeriodo);
    if ((novoPeriodo === 'dia' || novoPeriodo === 'semana' || novoPeriodo === 'periodo') && modoPeriodo === 'competencia') {
      setModoPeriodo('vencimento');
      salvarModoFiltroPeriodoObrigacao('vencimento');
    }
  };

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
      const year = currentDate.getFullYear();
      const monthIso = `${year}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`;
      baseObrigacoes = obrigacoes.filter(t => obrigacaoPertenceAoMes(t, monthIso, modoPeriodo));
    } else if (viewPeriod === 'ano') {
      const year = currentDate.getFullYear();
      baseObrigacoes = obrigacoes.filter(t => obrigacaoPertenceAoAno(t, year, modoPeriodo));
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
  }, [obrigacoes, selectedDateKey, filterStatus, viewPeriod, modoPeriodo, selectedDate, currentDate, rangeStart, rangeEnd]);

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
      <StandardMonthCalendar
        year={currentDate.getFullYear()}
        month={currentDate.getMonth()}
        onMonthChange={(year, month) => {
          const next = new Date(year, month, 1);
          setCurrentDate(next);
          setSelectedDate(next);
        }}
        onDayClick={iso => {
          const date = new Date(`${iso}T12:00:00`);
          if (viewPeriod === 'periodo') {
            if (!rangeStart || rangeEnd) {
              setRangeStart(date);
              setRangeEnd(null);
            } else {
              setRangeEnd(date);
            }
          }
          setSelectedDate(date);
        }}
        selectedDate={selectedDateKey}
        rangeStart={rangeStart ? formatDate(rangeStart) : null}
        rangeEnd={rangeEnd ? formatDate(rangeEnd) : null}
        getIndicators={iso => {
          const status = getDayStatus(new Date(`${iso}T12:00:00`));
          const config = status === 'delayed' ? { color: 'bg-rose-500', label: 'Atrasado' }
            : status === 'urgent' ? { color: 'bg-amber-500', label: 'Urgente' }
              : status === 'pending' ? { color: 'bg-blue-400', label: 'Pendente' }
                : status === 'done' ? { color: 'bg-emerald-400', label: 'Concluído' } : null;
          return config ? [{ id: status!, ...config }] : [];
        }}
        legend={[
          { id: 'delayed', color: 'bg-rose-500', label: 'Atrasado' },
          { id: 'urgent', color: 'bg-amber-500', label: 'Urgente' },
          { id: 'pending', color: 'bg-blue-400', label: 'Pendente' },
          { id: 'done', color: 'bg-emerald-400', label: 'Concluído' },
        ]}
        className="lg:col-span-4"
      />

      {/* Painel Lateral (2/3) */}
      <div className="lg:col-span-8 flex flex-col gap-4 h-[500px] lg:h-auto min-w-0">
        <div className="flex flex-col gap-3 min-w-0">
          {/* Linha 1: Título + Seletor de Status */}
          <div className="flex flex-wrap items-start sm:items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <h4 className="font-bold text-slate-800 flex items-center gap-2 whitespace-nowrap">
                Obrigações {
                  viewPeriod === 'dia' ? 'do Dia' :
                  viewPeriod === 'semana' ? 'da Semana' :
                  viewPeriod === 'mes' ? (modoPeriodo === 'competencia' ? 'da Competência' : 'do Mês') :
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
                  ? 'Filtro por período semanal (por vencimento)'
                  : viewPeriod === 'mes'
                  ? (modoPeriodo === 'competencia'
                    ? `Competência de ${currentDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' })}`
                    : `Vencimentos em ${currentDate.toLocaleString('pt-BR', { month: 'long', year: 'numeric' })}`)
                  : viewPeriod === 'ano'
                  ? (modoPeriodo === 'competencia'
                    ? `Competências do ano de ${currentDate.getFullYear()}`
                    : `Vencimentos no ano de ${currentDate.getFullYear()}`)
                  : rangeStart && rangeEnd
                  ? `De ${rangeStart.toLocaleDateString('pt-BR')} até ${rangeEnd.toLocaleDateString('pt-BR')}`
                  : 'Selecione o período no calendário'
                }
              </p>
            </div>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="w-full sm:w-auto shrink-0 text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-1.5 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
            >
              <option value="todos">Todas Obrigações</option>
              <option value="pendentes">Pendentes</option>
              <option value="atrasados">Em Atraso</option>
              <option value="concluidos">Concluídas</option>
            </select>
          </div>

          {/* Linha 2: Período + Modo (Por vencimento / Por competência) */}
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="inline-flex flex-wrap items-center bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => alterarViewPeriod('dia')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase whitespace-nowrap transition-all ${viewPeriod === 'dia' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Dia
              </button>
              <button
                type="button"
                onClick={() => alterarViewPeriod('semana')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase whitespace-nowrap transition-all ${viewPeriod === 'semana' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Semana
              </button>
              <button
                type="button"
                onClick={() => alterarViewPeriod('mes')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase whitespace-nowrap transition-all ${viewPeriod === 'mes' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Mês
              </button>
              <button
                type="button"
                onClick={() => alterarViewPeriod('ano')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase whitespace-nowrap transition-all ${viewPeriod === 'ano' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Ano
              </button>
              <button
                type="button"
                onClick={() => alterarViewPeriod('periodo')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase whitespace-nowrap transition-all ${viewPeriod === 'periodo' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Período
              </button>
            </div>

            <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/70">
              <button
                type="button"
                onClick={() => alterarModoPeriodo('vencimento')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold whitespace-nowrap transition-all ${modoPeriodo === 'vencimento' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Por vencimento
              </button>
              <button
                type="button"
                onClick={() => alterarModoPeriodo('competencia')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold whitespace-nowrap transition-all ${modoPeriodo === 'competencia' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Por competência
              </button>
            </div>
          </div>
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
