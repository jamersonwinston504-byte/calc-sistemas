import { useState, useEffect } from 'react';
import { 
 ACTIONS, 
 EVENTS, 
 STATUS, 
 Step, 
 EventData,
 TooltipRenderProps,
 Joyride
} from 'react-joyride';
import { db, auth } from '../services/firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { Page } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronRight, ChevronLeft, X, Sparkles } from 'lucide-react';

interface OnboardingTourProps {
 onNavigate: (page: Page) => void;
}

// Estendemos o tipo Step para incluir nossa propriedade customizada
interface CustomStep extends Step {
 requireAction?: boolean;
 spotlightClicks?: boolean;
}

// Componente de Tooltip Customizado (Design de Luxo)
const CustomTooltip = ({
 index,
 step,
 backProps,
 closeProps,
 primaryProps,
 skipProps,
 tooltipProps,
 isLastStep,
 size,
 actionPerformed
}: TooltipRenderProps & { step: CustomStep; actionPerformed: boolean }) => {
 return (
 <div
 {...tooltipProps}
 className="max-w-[200px] bg-white border border-slate-200 shadow-[0_20px_50px_rgba(0,0,0,0.1)] rounded-[20px] overflow-hidden animate-in fade-in zoom-in duration-300"
 >
 <div className="p-3.5">
 {/* Header com Progresso */}
 <div className="flex items-center justify-between mb-4">
 <div className="flex items-center gap-2">
 <span className="text-[8px] font-bold text-slate-400">
 Passo {index + 1} de {size}
 </span>
 </div>
 <button {...skipProps} title="Pular tour" className="text-slate-400 hover:text-slate-900 transition-colors">
 <X size={14} />
 </button>
 </div>

 {/* Conteúdo */}
 <div className="space-y-2">
 {step.title && (
 <h3 className="text-[13px] font-bold text-slate-900 ">
 {step.title}
 </h3>
 )}
 <div className="text-slate-600 text-[10px] font-medium leading-normal">
 {step.content}
 {step.requireAction && !actionPerformed && (
 <p className="mt-2 text-blue-600 font-bold animate-pulse">
 Clique acima para continuar.
 </p>
 )}
 {actionPerformed && (
 <p className="mt-2 text-green-600 font-bold">
 Concluído! Clique em Próximo para seguir.
 </p>
 )}
 </div>
 </div>

 {/* Ações */}
 <div className="mt-5 flex flex-col gap-2">
 {(!step.requireAction || actionPerformed) && (
 <button
 {...primaryProps}
 className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-[9px] font-bold transition-all shadow-lg hover:shadow-blue-500/10 active:scale-[0.98] outline-none border-none ring-0 focus:ring-0"
 >
 {isLastStep ? 'Começar' : 'Próximo'}
 {!isLastStep && <ChevronRight size={10} />}
 </button>
 )}

 <div className="flex items-center justify-between px-1">
 {index > 0 ? (
 <button
 {...backProps}
 className="flex items-center gap-1.5 text-[8px] font-bold text-slate-400 hover:text-slate-900 transition-all "
 >
 <ChevronLeft size={10} />
 Voltar
 </button>
 ) : (
 <div />
 )}

 <button
 {...skipProps}
 className="text-[8px] font-bold text-slate-400 hover:text-red-500 transition-all "
 >
 Pular
 </button>
 </div>
 </div>
 </div>

 {/* Barra de Progresso Inferior */}
 <div className="h-1 w-full bg-slate-100">
 <motion.div
 initial={{ width: 0 }}
 animate={{ width: `${((index + 1) / size) * 100}%` }}
 className="h-full bg-blue-600"
 />
 </div>
 </div>
 );
};

export default function OnboardingTour({ onNavigate }: OnboardingTourProps) {
 const [run, setRun] = useState(false);
 const [stepIndex, setStepIndex] = useState(0);
 const [actionPerformed, setActionPerformed] = useState(false);

 const steps: CustomStep[] = [
 {
 target: 'body',
 placement: 'center',
 title: 'Bem-vindo ao Calc!',
 content: 'Vamos fazer um tour rápido para você dominar as ferramentas que vão automatizar sua rotina contábil.',
 skipBeacon: true,
 },
 {
 target: '#step-tab-office',
 title: 'Perfis',
 content: 'Em "Perfis" na barra lateral você encontra os dados do seu escritório. Na aba "Escritório", configure as informações que aparecerão nos seus relatórios.',
 placement: 'bottom',
 hideOverlay: true,
 requireAction: true,
 spotlightClicks: true,
 },
 {
 target: '#step-logo-upload',
 title: 'Identidade Visual',
 content: 'Aqui você faz o upload da logo do seu escritório. Seus relatórios sairão com sua marca.',
 placement: 'right',
 hideOverlay: true,
 },
 {
 target: '#step-clients-add',
 title: 'Gestão de Clientes',
 content: 'Vamos cadastrar seu primeiro cliente para ver como funciona.',
 placement: 'bottom',
 hideOverlay: true,
 requireAction: true,
 spotlightClicks: true,
 },
 {
 target: '#step-selector',
 title: 'Preenchimento Mestre',
 content: 'Nas calculadoras, use este campo para buscar um cliente. O Calc buscará o regime tributário e estado automaticamente para você.',
 placement: 'bottom',
 hideOverlay: true,
 },
 {
 target: '#step-reports',
 title: 'Relatórios e Inteligência',
 content: 'Acesse todos os seus relatórios salvos e PDFs aqui na página de relatórios. Organize suas simulações em um só lugar.',
 placement: 'right',
 hideOverlay: true,
 }
 ];

 // Função centralizada para pegar a página de cada passo
 const getPage = (index: number) => {
 if (index === 1 || index === 2) return 'profile';
 if (index === 3) return 'clientes';
 if (index === 4) return 'icms-antecipado';
 if (index === 5) return 'reports';
 return 'dashboard';
 };

 // Função centralizada para sincronizar a navegação de página com o passo do tour
 const syncPageNavigation = (index: number) => {
 onNavigate(getPage(index) as Page);
 };

 // Listener especial para o passo de criação de cliente
 useEffect(() => {
 if (!run || stepIndex !== 3) return;

 const handleClientCreated = () => {
 setActionPerformed(true);
 };

 window.addEventListener('tourClientCreated', handleClientCreated);
 return () => window.removeEventListener('tourClientCreated', handleClientCreated);
 }, [run, stepIndex]);

 // Listener para avançar o tour em cliques nos elementos alvo
 useEffect(() => {
 if (!run) return;

 const currentStep = steps[stepIndex];
 if (!currentStep?.requireAction) return;
 // O passo 3 usa o evento 'tourClientCreated' em vez de clique
 if (stepIndex === 3) return;

 const handleClick = (e: MouseEvent) => {
 const target = document.querySelector(currentStep.target as string);
 if (target && target.contains(e.target as Node)) {
 const nextIndex = stepIndex + 1;

 // Verifica se a próxima página é a mesma
 const currentPage = getPage(stepIndex);
 const nextPage = getPage(nextIndex);

 if (currentPage === nextPage) {
 // MESMA PÁGINA: Avança automático para ser fluido
 syncPageNavigation(nextIndex);
 setTimeout(() => {
 setStepIndex(nextIndex);
 }, 600);
 } else {
 // PÁGINA DIFERENTE: Apenas marca como realizado e deixa o usuário pronto
 setActionPerformed(true);
 }
 }
 };

 document.addEventListener('click', handleClick);
 return () => document.removeEventListener('click', handleClick);
 }, [run, stepIndex, steps]);

 useEffect(() => {
 const checkFirstLogin = async () => {
 const user = auth.currentUser;
 if (!user) return;

 const userDoc = await getDoc(doc(db, 'usuarios', user.uid));
 if (userDoc.exists()) {
 const data = userDoc.data();
 if (data.firstLogin !== false) {
 setTimeout(() => setRun(true), 2000);
 }
 } else {
 setTimeout(() => setRun(true), 2000);
 }
 };

 checkFirstLogin();
 }, []);

 const handleJoyrideCallback = async (data: EventData) => {
 const { action, index, status, type } = data;

 if (([STATUS.FINISHED, STATUS.SKIPPED] as string[]).includes(status)) {
 setRun(false);
 const user = auth.currentUser;
 if (user) {
 await updateDoc(doc(db, 'usuarios', user.uid), {
 firstLogin: false
 });
 }
 } else if (type === EVENTS.STEP_AFTER) {
 const isMovingForward = action === ACTIONS.NEXT;
 const nextIndex = index + (isMovingForward ? 1 : -1);

 // Sincroniza a navegação
 syncPageNavigation(nextIndex);

 // Aguarda a renderização da nova página antes de avançar o step
 if (!steps[index].requireAction || (actionPerformed && isMovingForward)) {
 setTimeout(() => {
 setStepIndex(nextIndex);
 setActionPerformed(false);
 }, 800);
 }
 } else if (type === EVENTS.TARGET_NOT_FOUND) {
 // Se não encontrar o alvo, tentamos forçar a navegação para o passo atual
 console.warn('Alvo não encontrado, tentando recuperar navegação...');
 syncPageNavigation(index);
 }
 };

 return (
 <Joyride
 stepIndex={stepIndex}
 steps={steps}
 run={run}
 continuous
 scrollToFirstStep
 tooltipComponent={(props: any) => <CustomTooltip {...props} actionPerformed={actionPerformed} />}
 onEvent={handleJoyrideCallback}
 styles={{
 overlay: {
 backgroundColor: 'rgba(0, 0, 0, 0.75)',
 }
 }}
 options={{
 primaryColor: '#1e40af',
 textColor: '#1e293b',
 backgroundColor: '#ffffff',
 zIndex: 1000,
 showProgress: true,
 buttons: ['back', 'primary', 'skip'],
 overlayClickAction: false,
 spotlightPadding: 16,
 spotlightRadius: 24,
 scrollOffset: 100,
 skipScroll: false,
 }}
 />
 );
}
