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
    <div className="py-6">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between text-left group"
      >
        <span className="text-sm font-bold text-slate-700 group-hover:text-blue-600 transition-colors">
          {question}
        </span>
        <ChevronDown
          size={18}
          className={`text-slate-400 transition-transform duration-300 ${open ? 'rotate-180 text-blue-600' : ''}`}
        />
      </button>
      <div className={`overflow-hidden transition-all duration-300 ${open ? 'max-h-40 opacity-100 mt-4' : 'max-h-0 opacity-0'}`}>
        <p className="text-xs text-slate-500 leading-relaxed">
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="text-center mb-14 space-y-3">
        <div className="flex items-center justify-center gap-2"><h1 className="text-3xl md:text-4xl font-bold text-slate-900">Planos e assinaturas</h1><PageHelp title="Planos e assinaturas" description="Compare os planos do Calc e escolha os recursos adequados ao tamanho e à rotina do escritório." items={["Confira recursos e limites incluídos em cada opção.", "A contratação libera os módulos correspondentes ao plano.", "A assinatura pode ser gerenciada posteriormente em Minha Assinatura."]} /></div>
        <p className="text-base text-slate-500 font-medium max-w-2xl mx-auto">
          Escolha o plano ideal para impulsionar o seu escritório e centralizar sua gestão contábil.
        </p>

        {isTrialActive && diasRestantesTrial !== null && (
          <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-100/50 text-blue-600 text-[10px] font-bold px-4 py-1.5 rounded-full shadow-sm">
            <Sparkles size={14} className="text-blue-500" />
            Você está no Teste Grátis — {diasRestantesTrial} dia{diasRestantesTrial !== 1 ? 's' : ''} restante{diasRestantesTrial !== 1 ? 's' : ''}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8 max-w-5xl mx-auto items-stretch">
        {PRICING_PLANS.map((plan) => {
          const key = plan.planKey || '';
          const isThisPlanActive = hasActivePlan && planStatus === key;
          const isThisPlanLoading = loadingPlan === key;
          const [reais, centavos] = plan.price.split(',');

          return (
            <div
              key={plan.name}
              className={`rounded-xl p-6 relative flex flex-col w-full transition-all duration-300 border ${isThisPlanActive
                  ? 'bg-blue-50 border-blue-500 shadow-md shadow-blue-100'
                  : plan.isPopular
                    ? 'bg-slate-900 border-blue-600 shadow-xl'
                    : 'bg-white border-slate-200 shadow-sm'
                }`}
            >
              {isThisPlanActive && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[9px] font-bold px-3 py-1 rounded-full whitespace-nowrap flex items-center gap-1 shadow-sm">
                  <CheckCircle2 size={10} /> Plano ativo
                </div>
              )}
              {!isThisPlanActive && plan.isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[9px] font-bold px-3 py-1 rounded-full whitespace-nowrap">
                  Mais popular
                </div>
              )}

              <div className="mb-1">
                <h3 className={`text-[11px] font-bold mb-1 ${isThisPlanActive ? 'text-blue-700' : plan.isPopular ? 'text-blue-300' : 'text-slate-500'
                  }`}>
                  {plan.name}
                </h3>
                <div className="flex items-baseline gap-0.5 my-1">
                  <span className={`text-[2rem] font-bold leading-none ${isThisPlanActive ? 'text-blue-900' : plan.isPopular ? 'text-white' : 'text-slate-900'
                    }`}>
                    R$ {reais}
                  </span>
                  <span className={`text-base font-semibold ${plan.isPopular ? 'text-slate-400' : 'text-slate-500'}`}>
                    ,{centavos}<span className="text-[11px] font-normal">/mês</span>
                  </span>
                </div>
                <p className={`text-[11px] leading-relaxed mt-2 ${isThisPlanActive ? 'text-blue-600' : plan.isPopular ? 'text-blue-200' : 'text-slate-400'
                  }`}>
                  {plan.description}
                </p>
              </div>

              <hr className={`my-3 ${isThisPlanActive ? 'border-blue-200' : plan.isPopular ? 'border-white/10' : 'border-slate-100'
                }`} />

              <ul className="space-y-2.5 flex-1 mb-5">
                {plan.features.map((feature, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <div className={`w-[15px] h-[15px] rounded-full flex items-center justify-center shrink-0 mt-0.5 text-[8px] font-bold ${isThisPlanActive ? 'bg-blue-100 text-blue-600' : plan.isPopular ? 'bg-blue-500/40 text-white' : 'bg-blue-50 text-blue-600'
                      }`}>
                      ✓
                    </div>
                    <span className={`text-[11px] leading-snug ${isThisPlanActive ? 'text-blue-900' : plan.isPopular ? 'text-white' : 'text-slate-700'
                      }`}>
                      {feature.text}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-auto">
                {isThisPlanActive ? (
                  <div className="w-full py-2.5 px-4 rounded-xl text-[12px] font-bold flex items-center justify-center gap-2 bg-blue-600 text-white cursor-default">
                    <CheckCircle2 size={14} /> Plano ativo
                  </div>
                ) : (
                  <button
                    disabled={!!loadingPlan}
                    onClick={() => iniciarCheckout(key)}
                    className={`w-full py-2.5 px-4 rounded-xl transition-all duration-200 text-[12px] font-bold flex items-center justify-center gap-2 ${plan.isPopular
                        ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/20'
                        : 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-600/20'
                      } ${isThisPlanLoading ? 'opacity-70 cursor-wait' : ''} disabled:opacity-60`}
                  >
                    {isThisPlanLoading && (
                      <div className="size-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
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
          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-white">
            <div>
              <p className="font-bold text-sm">7 dias de Teste Grátis — Plano Escritório completo</p>
              <p className="text-blue-100 text-xs mt-1">Sem cartão de crédito. Sem compromisso. Todos os módulos liberados.</p>
            </div>
            <button className="shrink-0 bg-white text-blue-600 hover:bg-blue-50 font-bold text-xs px-6 py-2.5 rounded-lg transition-all whitespace-nowrap">
              Começar teste grátis
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap justify-center items-center gap-x-12 gap-y-4 mb-24 mt-16 py-6 border-y border-slate-100 text-slate-500 font-medium text-xs">
        <div className="flex items-center gap-2"><Lock size={14} className="text-blue-500" /> Pagamento 100% Seguro</div>
        <div className="flex items-center gap-2"><XCircle size={14} className="text-red-500" /> Cancele quando quiser</div>
        <div className="flex items-center gap-2"><Zap size={14} className="text-blue-500" /> Liberação imediata</div>
      </div>

      <div className="max-w-4xl mx-auto mb-20">
        <h2 className="text-2xl font-bold text-slate-800 text-center mb-10">Perguntas frequentes</h2>
        <div className="space-y-2 bg-white rounded-xl overflow-hidden border border-slate-200 shadow-sm p-2">
          {faqData.map((item, index) => (
            <div key={index} className={index !== 0 ? 'border-t border-slate-100' : ''}>
              <FaqItem question={item.question} answer={item.answer} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
