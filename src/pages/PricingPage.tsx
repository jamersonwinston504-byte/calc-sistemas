import React, { useState } from 'react';
import PageHelp from '../components/PageHelp';
import {
  CheckCircle2,
  Sparkles,
  XCircle,
  Zap,
  Lock,
  ChevronDown
} from 'lucide-react';
import { httpsCallable } from 'firebase/functions';
import { auth, functions } from '../services/firebase';
import { PRICING_PLANS } from '../constants';
import { STRIPE_PRICES as STRIPE_PLAN_PRICES } from '../config/stripe';
import { Page } from '../types';

interface FAQItemProps {
  question: string;
  answer: string;
  isOpen?: boolean;
}

function FaqItem({ question, answer, isOpen = false }: FAQItemProps) {
  const [open, setOpen] = useState(isOpen);
  return (
    <div className="px-6 py-5">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between text-left group gap-4"
      >
        <span className="text-sm font-semibold text-[#1F1F1F] group-hover:text-[var(--m3-primary)] transition-colors">
          {question}
        </span>
        <ChevronDown
          size={18}
          className={`text-[#747775] shrink-0 transition-transform duration-300 ${open ? 'rotate-180 text-[var(--m3-primary)]' : ''}`}
        />
      </button>
      <div className={`overflow-hidden transition-all duration-300 ${open ? 'max-h-48 opacity-100 mt-3' : 'max-h-0 opacity-0'}`}>
        <p className="text-sm text-[#444746] leading-relaxed">
          {answer}
        </p>
      </div>
    </div>
  );
}

interface PricingPageProps {
  isTrialActive: boolean;
  diasRestantesTrial: number | null;
  hasActivePlan: boolean;
  planStatus: string | null;
  onNavigate: (page: Page) => void;
}

import { useAuth } from '../contexts/AuthContext';

export default function PricingPage({
  isTrialActive,
  diasRestantesTrial,
  hasActivePlan,
  planStatus,
  onNavigate
}: PricingPageProps) {
  const { hasHadSubscription } = useAuth();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);

  const iniciarCheckout = async (planKey: string) => {
    const user = auth.currentUser;
    if (!user) {
      alert('Faça login ou crie uma conta para assinar');
      window.location.hash = '#login';
      return;
    }

    const priceId = (STRIPE_PLAN_PRICES as any)[planKey];
    if (!priceId) {
      alert('Plano indisponível no momento. Configure os IDs do Stripe.');
      return;
    }

    setLoadingPlan(planKey);
    try {
      const createCheckout = httpsCallable(functions, 'createCheckoutSession');
      const response = await createCheckout({
        price: priceId,
        success_url: window.location.origin + '/dashboard',
        cancel_url: window.location.origin + '/pricing',
      });

      const { url } = response.data as { url: string };
      if (url) {
        window.location.assign(url);
      } else {
        throw new Error('URL de checkout não retornada pelo servidor.');
      }
    } catch (err: any) {
      console.error('Erro detalhado ao iniciar checkout:', err);
      alert(`Erro ao processar assinatura: ${err.message || 'Erro de conexão com o servidor'}`);
      setLoadingPlan(null);
    }
  };

  const faqData = [
    {
      question: "Existe limite de usuários no sistema?",
      answer: "Não! Todos os planos permitem que você cadastre sua equipe para trabalhar simultaneamente. O que muda entre os planos é a quantidade de clientes (empresas) que você pode gerenciar e o acesso a ferramentas avançadas de gestão."
    },
    {
      question: "Como funciona o limite de clientes?",
      answer: "Cada empresa cadastrada com CNPJ único conta como um cliente. Se você atingir o limite do seu plano, o sistema avisará e você poderá fazer o upgrade instantâneo para continuar crescendo sem perder nenhum dado."
    },
    {
      question: "O Portal do Cliente é personalizado com a minha marca?",
      answer: "Sim! No Plano Escritório, o portal que seu cliente acessa exibe a logo e as cores do seu escritório contábil. Nos planos Consultor, a personalização aparece nos relatórios em PDF enviados."
    },
    {
      question: "Meus dados e os dos meus clientes estão seguros?",
      answer: "Totalmente. Utilizamos criptografia de nível bancário e armazenamento em nuvem de alta disponibilidade (Google Cloud). Além disso, o Protocolo de Ciência Digital garante que você tenha prova jurídica de que cada guia foi entregue e visualizada."
    },
    {
      question: "O que acontece se eu ultrapassar os 7 dias de teste grátis?",
      answer: "Após os 7 dias de teste no Plano Escritório, suas funcionalidades premium serão pausadas até que você escolha um dos planos. Mas fique tranquilo: nenhum dado será apagado. Tudo o que você configurou no trial estará te esperando assim que a assinatura for ativada."
    }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-16">
      <div className="text-center mb-12 space-y-3">
        <div className="flex items-center justify-center gap-2">
          <h1 className="text-2xl md:text-3xl font-semibold text-[#1F1F1F] tracking-tight">Planos e assinaturas</h1>
          <PageHelp title="Planos e assinaturas" description="Compare os planos do Calc e escolha os recursos adequados ao tamanho e à rotina do escritório." items={["Confira recursos e limites incluídos em cada opção.", "A contratação libera os módulos correspondentes ao plano.", "A assinatura pode ser gerenciada posteriormente em Minha Assinatura."]} />
        </div>
        <p className="text-sm sm:text-base text-[#444746] max-w-2xl mx-auto">
          Escolha o plano ideal para impulsionar o seu escritório e centralizar sua gestão contábil.
        </p>

        {isTrialActive && diasRestantesTrial !== null && (
          <div className="inline-flex items-center gap-2 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] text-xs font-medium px-4 py-1.5 rounded-full tabular-nums">
            <Sparkles size={14} />
            Você está no Teste Grátis — {diasRestantesTrial} dia{diasRestantesTrial !== 1 ? 's' : ''} restante{diasRestantesTrial !== 1 ? 's' : ''}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-8 max-w-5xl mx-auto items-stretch">
        {PRICING_PLANS.map((plan) => {
          const key = plan.planKey || '';
          const isThisPlanActive = hasActivePlan && planStatus === key;
          const isThisPlanLoading = loadingPlan === key;
          const [reais, centavos] = plan.price.split(',');

          return (
            <div
              key={plan.name}
              className={`rounded-2xl p-6 sm:p-7 relative flex flex-col w-full transition-all duration-300 border-0 ${isThisPlanActive
                  ? 'bg-[var(--m3-primary-container)]/50 ring-2 ring-[var(--m3-primary)] shadow-[0_4px_16px_rgba(15,23,42,0.08)]'
                  : plan.isPopular
                    ? 'bg-white ring-2 ring-[var(--m3-primary)] shadow-[0_6px_20px_rgba(15,23,42,0.08)]'
                    : 'bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_4px_14px_rgba(15,23,42,0.07)]'
                }`}
            >
              {isThisPlanActive && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[var(--m3-primary)] text-white text-[11px] font-medium px-3.5 py-1 rounded-full whitespace-nowrap flex items-center gap-1.5 shadow-sm">
                  <CheckCircle2 size={12} /> Plano ativo
                </div>
              )}
              {!isThisPlanActive && plan.isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[var(--m3-primary)] text-white text-[11px] font-medium px-3.5 py-1 rounded-full whitespace-nowrap shadow-sm">
                  Mais popular
                </div>
              )}

              <div className="mb-2">
                <h3 className={`text-xs font-semibold mb-2 ${isThisPlanActive || plan.isPopular ? 'text-[var(--m3-primary)]' : 'text-[#444746]'}`}>
                  {plan.name}
                </h3>
                <div className="flex items-baseline gap-0.5 my-1 tabular-nums">
                  <span className="text-[2rem] font-semibold leading-none text-[#1F1F1F] tracking-tight">
                    R$ {reais}
                  </span>
                  <span className="text-base font-medium text-[#444746]">
                    ,{centavos}<span className="text-xs font-normal text-[#747775]">/mês</span>
                  </span>
                </div>
                <p className="text-xs leading-relaxed mt-2.5 text-[#444746]">
                  {plan.description}
                </p>
              </div>

              <hr className="my-4 border-[#eef2f6]" />

              <ul className="space-y-3 flex-1 mb-6">
                {plan.features.map((feature, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <div className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-[10px] font-bold bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]">
                      ✓
                    </div>
                    <span className="text-xs leading-snug text-[#444746]">
                      {feature.text}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-auto">
                {isThisPlanActive ? (
                  <div className="w-full py-2.5 px-5 rounded-full text-xs font-medium flex items-center justify-center gap-2 bg-[var(--m3-primary)] text-white cursor-default">
                    <CheckCircle2 size={14} /> Plano ativo
                  </div>
                ) : (
                  <button
                    disabled={!!loadingPlan}
                    onClick={() => iniciarCheckout(key)}
                    className={`w-full py-2.5 px-5 rounded-full transition-all duration-200 text-xs font-medium flex items-center justify-center gap-2 ${plan.isPopular
                        ? 'bg-[var(--m3-primary)] hover:opacity-95 text-white'
                        : 'bg-[var(--m3-primary-container)] hover:bg-[var(--m3-primary)] text-[var(--m3-on-primary-container)] hover:text-white'
                      } ${isThisPlanLoading ? 'opacity-70 cursor-wait' : ''} disabled:opacity-60`}
                  >
                    {isThisPlanLoading && (
                      <div className="size-3.5 rounded-full border-2 border-current/30 border-t-current animate-spin" />
                    )}
                    {isThisPlanLoading ? 'Redirecionando...' : (hasHadSubscription ? 'Renovar' : 'Assinar')}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!hasActivePlan && isTrialActive && !hasHadSubscription && (
        <div className="mt-8 max-w-5xl mx-auto">
          <div className="bg-[var(--m3-primary-container)] rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-[var(--m3-on-primary-container)]">
            <div>
              <p className="font-semibold text-sm">7 dias de Teste Grátis — Plano Escritório completo</p>
              <p className="opacity-80 text-xs mt-1">Sem cartão de crédito. Sem compromisso. Todos os módulos liberados.</p>
            </div>
            <button
              onClick={() => onNavigate('dashboard')}
              className="shrink-0 bg-[var(--m3-primary)] text-white hover:opacity-95 font-medium text-xs px-6 py-2.5 rounded-full transition-all whitespace-nowrap"
            >
              Começar teste grátis
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap justify-center items-center gap-x-10 gap-y-4 my-14 py-5 border-y border-[#eef2f6] text-[#444746] font-medium text-xs">
        <div className="flex items-center gap-2"><Lock size={14} className="text-[var(--m3-primary)]" /> Pagamento 100% seguro</div>
        <div className="flex items-center gap-2"><XCircle size={14} className="text-[#B3261E]" /> Cancele quando quiser</div>
        <div className="flex items-center gap-2"><Zap size={14} className="text-[var(--m3-primary)]" /> Liberação imediata</div>
      </div>

      <div className="max-w-4xl mx-auto">
        <h2 className="text-xl font-semibold text-[#1F1F1F] text-center mb-6">Perguntas frequentes</h2>
        <div className="bg-white rounded-2xl overflow-hidden border-0 shadow-[0_1px_3px_rgba(15,23,42,0.04)] divide-y divide-[#f1f5f9]">
          {faqData.map((item, index) => (
            <div key={index}>
              <FaqItem question={item.question} answer={item.answer} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
