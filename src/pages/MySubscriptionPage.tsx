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
    <div className="max-w-5xl mx-auto pb-16">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate('dashboard')}
            className="group w-9 h-9 flex items-center justify-center bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-[#F0F4F9] rounded-full transition-colors"
            title="Voltar"
          >
            <ArrowLeft size={18} className="text-[#444746] group-hover:text-[#1F1F1F] transition-colors" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">Minha assinatura</h1>
              <PageHelp title="Minha Assinatura" description="Consulte o plano contratado, os recursos disponíveis e as informações de cobrança da conta Calc." items={["Veja o plano ativo e seus limites.", "Acesse as opções de alteração ou gerenciamento da assinatura.", "Recursos bloqueados dependem da disponibilidade do plano."]} />
            </div>
          </div>
        </div>

        <div className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full ${isCanceling
          ? 'bg-[#FEF7E0] text-[#7A4100]'
          : statusAtivo
            ? 'bg-[#E6F4EA] text-[#137333]'
            : 'bg-[#F0F4F9] text-[#444746]'
          }`}
        >
          <div className={`size-2 rounded-full ${isCanceling ? 'bg-[#B06000] animate-pulse' : statusAtivo ? 'bg-[#137333]' : 'bg-[#747775]'}`} />
          <span className="text-xs font-medium">{statusLabel}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden flex flex-col">
          <div className="p-7 md:p-8 flex-1">
            <div className="flex items-center justify-between mb-6">
              <span className="text-xs font-medium text-[#747775]">Plano atual</span>
              {plan?.badge && (
                <span className="px-3 py-1 text-xs font-medium rounded-full bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]">
                  {plan.badge}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-semibold text-[#1F1F1F] tracking-tight">
                {planStatus === 'expirado' ? 'Assinatura Expirada' : isTrial ? 'Plano Teste' : plan?.label || 'Plano básico'}
              </h2>
              <p className="text-[#444746] text-sm">
                {planStatus === 'expirado'
                  ? 'Sua assinatura expirou. Renove agora para recuperar o acesso aos módulos e ferramentas.'
                  : isTrial
                    ? 'Experimente todos os recursos premium sem custos.'
                    : 'Acesso completo às ferramentas habilitadas.'}
              </p>
            </div>

            <div className="mt-8 pt-6 border-t border-[#eef2f6] grid grid-cols-2 gap-6">
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#747775] flex items-center gap-1.5">
                  <Calendar size={13} /> Próxima cobrança
                </p>
                <p className="text-sm font-semibold text-[#1F1F1F] tabular-nums">{renovacao}</p>
                <p className="text-[11px] text-[#747775] leading-snug">{descricaoCobrancaExibida}</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#747775] flex items-center gap-1.5">
                  <CreditCard size={13} /> Valor do ciclo
                </p>
                <p className="text-sm font-semibold text-[#1F1F1F] tabular-nums">{isTrial ? 'Gratuito' : plan?.price || 'R$ 0,00'}</p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 bg-[#F8FAFD] border-t border-[#eef2f6] flex flex-col sm:flex-row gap-3">
            <button
              onClick={abrirPortalCliente}
              disabled={portalLoading}
              className="flex-1 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] text-[#444746] px-5 py-2.5 rounded-full text-xs font-medium hover:bg-[#F0F4F9] hover:text-[#1F1F1F] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {portalLoading ? 'Processando...' : (
                <>
                  <Settings size={14} />
                  Gerenciar faturamento
                </>
              )}
            </button>
            <button
              onClick={() => onNavigate('pricing')}
              className="flex-1 bg-[var(--m3-primary)] text-white px-5 py-2.5 rounded-full text-xs font-medium hover:opacity-95 transition-all flex items-center justify-center gap-2"
            >
              <Zap size={14} />
              Mudar de plano
            </button>
          </div>
        </div>

        <div className="space-y-5">
          <div className="bg-white border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-6 sm:p-7 space-y-5">
            <h3 className="text-sm font-semibold text-[#1F1F1F]">Seu kit de ferramentas</h3>

            <div className="space-y-2">
              {[
                {
                  label: 'Calculadoras',
                  desc: 'Fiscal, pessoal e gestão com atalhos mais claros para a rotina diária.',
                  icon: <Calculator className="text-[var(--m3-primary)]" size={18} />,
                },
                {
                  label: 'Gestão de Processos',
                  desc: 'Fluxos, responsáveis, etapas e acompanhamento por cliente em uma única trilha.',
                  icon: <Layers className="text-[#137333]" size={18} />,
                },
                {
                  label: 'Gestão de Obrigações',
                  desc: 'Competência, vencimento, prioridade e automação no módulo novo.',
                  icon: <CheckCircle2 className="text-[var(--m3-primary)]" size={18} />,
                },
                {
                  label: 'Relatórios em PDF',
                  desc: 'Entregas com identidade visual, histórico e protocolo digital.',
                  icon: <FileBadge2 className="text-[#B06000]" size={18} />,
                },
              ].map((item, i) => (
                <div key={i} className="flex gap-3.5 p-3 rounded-xl hover:bg-[#F8FAFD] transition-colors">
                  <div className="size-10 rounded-xl bg-[#F0F4F9] flex items-center justify-center shrink-0">
                    {item.icon}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#1F1F1F]">{item.label}</p>
                    <p className="text-xs text-[#444746] mt-0.5 leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[var(--m3-primary-container)]/70 rounded-2xl p-6 relative overflow-hidden">
            <h3 className="text-sm font-semibold text-[var(--m3-on-primary-container)] mb-2">Suporte prioritário</h3>
            <p className="text-[var(--m3-on-primary-container)]/80 text-xs leading-relaxed mb-5">
              Como assinante, você possui canal direto com nosso time para dúvidas sobre uso, implantação e operação das ferramentas.
            </p>
            <button
              onClick={() => onNavigate('central-ajuda')}
              className="inline-flex items-center gap-2 bg-[var(--m3-primary)] text-white px-5 py-2 rounded-full text-xs font-medium hover:opacity-95 transition-all"
            >
              Falar com consultor <ArrowLeft className="rotate-180" size={13} />
            </button>
          </div>
        </div>
      </div>

      {isCanceling && (
        <div className="mt-6 bg-[#FEF7E0] rounded-2xl p-6 flex flex-col md:flex-row items-center gap-5">
          <div className="size-12 bg-white/80 rounded-full flex items-center justify-center text-[#7A4100] shrink-0">
            <AlertTriangle size={22} />
          </div>
          <div className="flex-1 text-center md:text-left">
            <h4 className="text-sm font-semibold text-[#7A4100] mb-1">Assinatura será encerrada</h4>
            <p className="text-xs text-[#7A4100]/90 leading-relaxed tabular-nums">
              Seu acesso continuará disponível até {renovacao}. Após esta data, você voltará ao plano gratuito e perderá acesso aos recursos Premium.
            </p>
          </div>
          <button
            onClick={abrirPortalCliente}
            className="bg-[#7A4100] text-white px-6 py-2.5 rounded-full text-xs font-medium hover:opacity-95 transition-all shrink-0"
          >
            Retomar assinatura
          </button>
        </div>
      )}
    </div>
  );
}
