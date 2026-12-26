import { useState } from 'react';
import PageHelp from '../components/PageHelp';
import { useAuth } from '../contexts/AuthContext';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../services/firebase';
import { Page } from '../types';
import {
  ArrowLeft,
  CreditCard,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Zap,
  Settings,
  Calculator,
  Layers,
  FileBadge2,
} from 'lucide-react';

const PLAN_INFO: Record<string, { label: string; price: string; badge: string; color: string; bg: string; border: string }> = {
  essencial: {
    label: 'Plano Essencial',
    price: 'R$ 59,90',
    badge: 'Essencial',
    color: 'text-blue-600',
    bg: 'bg-blue-50',
    border: 'border-blue-100',
  },
  consultor: {
    label: 'Plano Consultor',
    price: 'R$ 129,90',
    badge: 'Consultor',
    color: 'text-indigo-600',
    bg: 'bg-indigo-50',
    border: 'border-indigo-100',
  },
  escritorio: {
    label: 'Plano Escritório',
    price: 'R$ 199,90',
    badge: 'Escritório',
    color: 'text-emerald-600',
    bg: 'bg-emerald-50',
    border: 'border-emerald-100',
  },
};

export default function MySubscriptionPage({ onNavigate }: { onNavigate: (page: Page) => void }) {
  const { isPremium, planStatus, trialFim, proximaRenovacao, cancelAtPeriodEnd, userData } = useAuth();
  const [portalLoading, setPortalLoading] = useState(false);

  const formatarDataAssinatura = (value: unknown) => {
    if (!value) return '';

    if (typeof value === 'string') {
      const texto = value.trim();
      if (!texto) return '';
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(texto)) return texto;

      const parsed = new Date(texto);
      return Number.isNaN(parsed.getTime()) ? texto : parsed.toLocaleDateString('pt-BR');
    }

    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return value.toLocaleDateString('pt-BR');
    }

    return '';
  };

  const estimarProximaCobranca = (value: unknown) => {
    if (!value) return '';

    let base: Date | null = null;
    if (value instanceof Date) {
      base = value;
    } else if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as any).toDate === 'function') {
      base = (value as any).toDate();
    } else if (typeof value === 'object' && value !== null && 'seconds' in value) {
      base = new Date((value as any).seconds * 1000);
    } else if (typeof value === 'string' || typeof value === 'number') {
      base = new Date(value);
    }

    if (!base || Number.isNaN(base.getTime())) return '';
    const estimated = new Date(base);
    estimated.setDate(estimated.getDate() + 30);
    return estimated.toLocaleDateString('pt-BR');
  };

  const abrirPortalCliente = async () => {
    setPortalLoading(true);
    try {
      const functionRef = httpsCallable<{ return_url: string }, { url: string }>(
        functions, 'createPortalSession',
      );
      const { data } = await functionRef({ return_url: window.location.origin }) as { data: { url: string } };
      window.location.assign(data.url);
    } catch (err) {
      console.error(err);
      alert('Não foi possível abrir o portal de faturamento.');
      setPortalLoading(false);
    }
  };

  const isTrial = planStatus === 'teste';
  const plan = isTrial ? null : PLAN_INFO[planStatus || ''];
  const proximaCobranca = !isTrial ? formatarDataAssinatura(proximaRenovacao) : '';
  const proximaCobrancaEstimada = !isTrial && !proximaCobranca
    ? estimarProximaCobranca(userData?.updatedAt || userData?.createdAt)
    : '';
  const renovacao = proximaCobranca
    ? proximaCobranca
    : proximaCobrancaEstimada
      ? proximaCobrancaEstimada
    : trialFim
      ? trialFim.toLocaleDateString('pt-BR')
      : 'Ainda não disponível';

  const descricaoCobranca = isTrial
    ? 'Fim do período de teste'
    : proximaCobranca
      ? 'Próximo ciclo confirmado'
      : 'A próxima cobrança aparecerá quando a assinatura concluir a sincronização';

  const descricaoCobrancaExibida = proximaCobrancaEstimada && !proximaCobranca && !isTrial
    ? 'Data estimada enquanto a assinatura conclui a sincronização'
    : descricaoCobranca;

  const statusAtivo = isPremium;
  const isCanceling = cancelAtPeriodEnd && !isTrial;
  const statusLabel = isTrial
    ? 'Teste ativo'
    : planStatus === 'expirado'
      ? 'Expirado'
      : userData?.status === 'pagamento_falhou'
        ? 'Pagamento pendente'
        : isCanceling
          ? 'Cancelamento agendado'
          : statusAtivo
            ? 'Assinatura ativa'
            : 'Inativa';

  return (
    <div className="max-w-5xl mx-auto pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate('dashboard')}
            className="group p-2.5 bg-[var(--m3-surface-lowest)] border border-[var(--m3-outline-variant)] hover:bg-[var(--m3-surface-container)] rounded-full transition-colors"
          >
            <ArrowLeft size={18} className="text-[var(--m3-on-surface-variant)] group-hover:text-[var(--m3-on-surface)] transition-colors" />
          </button>
          <div>
            <div className="flex items-center gap-2"><h1 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Minha Assinatura</h1><PageHelp title="Minha Assinatura" description="Consulte o plano contratado, os recursos disponíveis e as informações de cobrança da conta Calc." items={["Veja o plano ativo e seus limites.", "Acesse as opções de alteração ou gerenciamento da assinatura.", "Recursos bloqueados dependem da disponibilidade do plano."]} /></div>
          </div>
        </div>

        <div className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full border ${isCanceling
          ? 'bg-[var(--m3-warning-container)] border-amber-200 text-[var(--m3-warning)]'
          : statusAtivo
            ? 'bg-[var(--m3-success-container)] border-emerald-200 text-[var(--m3-success)]'
            : 'bg-[var(--m3-surface-container)] border-[var(--m3-outline-variant)] text-[var(--m3-on-surface-variant)]'
          }`}
        >
          <div className={`size-2 rounded-full ${isCanceling ? 'bg-amber-500 animate-pulse' : statusAtivo ? 'bg-emerald-500' : 'bg-slate-400'}`} />
          <span className="text-xs font-semibold">{statusLabel}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="m3-card overflow-hidden flex flex-col">
          <div className="p-7 md:p-8 flex-1">
            <div className="flex items-center justify-between mb-6">
              <span className="text-xs font-semibold text-[var(--m3-on-surface-variant)]">Plano atual</span>
              {plan?.badge && (
                <span className={`px-3 py-1 text-[10px] font-bold rounded-md ${plan.bg} ${plan.color} border ${plan.border}`}>
                  {plan.badge}
                </span>
              )}
            </div>

            <div className="space-y-1">
              <h2 className="text-3xl font-black text-slate-900 tracking-tighter">
                {planStatus === 'expirado' ? 'Assinatura Expirada' : isTrial ? 'Plano Teste' : plan?.label || 'Plano básico'}
              </h2>
              <p className="text-slate-500 text-sm font-medium">
                {planStatus === 'expirado'
                  ? 'Sua assinatura expirou. Renove agora para recuperar o acesso aos módulos e ferramentas.'
                  : isTrial
                    ? 'Experimente todos os recursos premium sem custos.'
                    : 'Acesso completo às ferramentas habilitadas.'}
              </p>
            </div>

            <div className="mt-10 grid grid-cols-2 gap-6">
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 flex items-center gap-2">
                  <Calendar size={12} /> Próxima cobrança
                </p>
                <p className="text-sm font-bold text-slate-700">{renovacao}</p>
                <p className="text-[10px] text-slate-400">{descricaoCobrancaExibida}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-bold text-slate-400 flex items-center gap-2">
                  <CreditCard size={12} /> Valor do ciclo
                </p>
                <p className="text-sm font-bold text-slate-700">{isTrial ? 'Gratuito' : plan?.price || 'R$ 0,00'}</p>
              </div>
            </div>
          </div>

          <div className="p-6 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row gap-4">
            <button
              onClick={abrirPortalCliente}
              disabled={portalLoading}
              className="flex-1 bg-white border border-slate-200 text-slate-700 px-6 py-3 rounded-lg text-[11px] font-bold hover:border-slate-300 hover:shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {portalLoading ? 'Processando...' : (
                <>
                  <Settings size={14} />
                  Gerenciar Faturamento
                </>
              )}
            </button>
            <button
              onClick={() => onNavigate('pricing')}
              className="flex-1 bg-blue-600 text-white px-6 py-3 rounded-lg text-[11px] font-bold hover:bg-blue-700 transition-all flex items-center justify-center gap-2 shadow-sm shadow-blue-600/10"
            >
              <Zap size={14} />
              Mudar de Plano
            </button>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-8 space-y-6">
            <h3 className="text-sm font-bold text-slate-900">Seu kit de ferramentas</h3>

            <div className="space-y-4">
              {[
                {
                  label: 'Calculadoras',
                  desc: 'Fiscal, pessoal e gestão com atalhos mais claros para a rotina diária.',
                  icon: <Calculator className="text-blue-500" size={18} />,
                },
                {
                  label: 'Gestão de Processos',
                  desc: 'Fluxos, responsáveis, etapas e acompanhamento por cliente em uma única trilha.',
                  icon: <Layers className="text-emerald-500" size={18} />,
                },
                {
                  label: 'Gestão de Obrigações',
                  desc: 'Competência, vencimento, prioridade e automação no módulo novo.',
                  icon: <CheckCircle2 className="text-indigo-500" size={18} />,
                },
                {
                  label: 'Relatórios em PDF',
                  desc: 'Entregas com identidade visual, histórico e protocolo digital.',
                  icon: <FileBadge2 className="text-amber-500" size={18} />,
                },
              ].map((item, i) => (
                <div key={i} className="flex gap-4 p-4 rounded-xl hover:bg-slate-50 transition-all border border-transparent hover:border-slate-100">
                  <div className="size-10 rounded-lg bg-slate-50 flex items-center justify-center border border-slate-100/50">
                    {item.icon}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">{item.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-lg p-8 relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-2xl -mr-16 -mt-16 group-hover:bg-white/10 transition-colors" />
            <div className="relative z-10">
              <h3 className="text-sm font-bold text-white mb-4">Suporte Prioritário</h3>
              <p className="text-slate-400 text-xs leading-relaxed mb-6">
                Como assinante, você possui canal direto com nosso time para dúvidas sobre uso, implantação e operação das ferramentas.
              </p>
              <button className="flex items-center gap-2 text-white text-[10px] font-bold hover:text-blue-400 transition-colors">
                Falar com consultor <ArrowLeft className="rotate-180" size={12} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {isCanceling && (
        <div className="mt-8 bg-amber-50 border border-amber-200 rounded-lg p-6 flex flex-col md:flex-row items-center gap-6">
          <div className="size-12 bg-amber-100 rounded-full flex items-center justify-center text-amber-600">
            <AlertTriangle size={24} />
          </div>
          <div className="flex-1 text-center md:text-left">
            <h4 className="text-sm font-bold text-amber-900 mb-1">Assinatura será encerrada</h4>
            <p className="text-xs text-amber-700 font-medium leading-relaxed">
              Seu acesso continuará disponível até {renovacao}. Após esta data, você voltará ao plano gratuito e perderá acesso aos recursos Premium.
            </p>
          </div>
          <button className="bg-amber-600 text-white px-8 py-3 rounded-lg text-[10px] font-bold hover:bg-amber-700 shadow-lg shadow-amber-600/20 active:scale-95 transition-all">
            Retomar Assinatura
          </button>
        </div>
      )}
    </div>
  );
}
