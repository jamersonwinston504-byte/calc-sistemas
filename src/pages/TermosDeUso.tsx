import React from 'react';
import { ChevronLeft, Shield } from 'lucide-react';
import Navbar from '../components/Navbar';
import { Page } from '../types';

interface TermosDeUsoProps {
 onNavigateBack: () => void;
 onNavigate: (page: Page) => void;
 onLogin: () => void;
 onStart: () => void;
}

const TermosDeUso: React.FC<TermosDeUsoProps> = ({ onNavigateBack, onNavigate, onLogin, onStart }) => {
 return (
 <div className="min-h-screen bg-slate-50 font-sans selection:bg-blue-100 selection:text-blue-900">
 <Navbar
 onLogin={onLogin}
 onStart={onStart}
 onNavigate={onNavigate}
 onNavigateToModules={() => onNavigate('funcionalidades')}
 />

 <div className="pt-24 pb-16 md:pt-32 md:pb-24 px-4 sm:px-6">
 <div className="max-w-3xl mx-auto">
 {/* Botão Voltar */}
 <button
 onClick={onNavigateBack}
 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-600 transition-colors mb-8 group"
 >
 <ChevronLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
 Voltar para o início
 </button>

 {/* Card de Conteúdo */}
 <div className="bg-white p-8 md:p-12 md:pb-20 rounded-[32px] shadow-sm border border-slate-200">
 <div className="flex items-center gap-3 mb-6">
 <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600">
 <Shield size={20} />
 </div>
 <h1 className="text-3xl md:text-4xl font-bold text-slate-900 ">
 Termos e Condições de Uso
 </h1>
 </div>

 <div className="text-sm text-slate-500 font-medium mb-12 pb-6 border-b border-slate-100">
 Última atualização: 12 de Março de 2026
 </div>

 <div className="prose prose-slate max-w-none">
 <h2 className="text-xl font-bold text-slate-900 mt-10 mb-4">1. Aceitação dos Termos</h2>
 <p className="text-base text-slate-600 leading-relaxed mb-6">
 Ao acessar e utilizar a plataforma Calc, você declara ter lido, compreendido e concordado em cumprir estes termos e todas as leis e regulamentos aplicáveis. Se você não concordar com qualquer um destes termos, está proibido de usar ou acessar este site.
 </p>

 <h2 className="text-xl font-bold text-slate-900 mt-10 mb-4">2. Natureza da Ferramenta</h2>
 <p className="text-base text-slate-600 leading-relaxed mb-6">
 O Calc é uma plataforma SaaS (Software as a Service) que fornece ferramentas de automação, simulação e inteligência para cálculos de departamento pessoal, área fiscal e gestão contábil estratégica. A ferramenta é destinada ao auxílio de profissionais e empresas do setor contábil e empresarial.
 </p>

 <h2 className="text-xl font-bold text-slate-900 mt-10 mb-4">3. Isenção de Responsabilidade Técnica (Cláusula de Barreira)</h2>
 <div className="bg-amber-50 border-l-4 border-amber-400 p-6 mb-8 rounded-r-2xl">
 <p className="text-base text-amber-900 leading-relaxed font-medium">
 <strong>IMPORTANTE:</strong> O Calc atua exclusivamente como um facilitador matemático e lógico baseado estritamente nos dados e parâmetros inseridos pelo usuário.
 </p>
 <p className="text-base text-amber-900 leading-relaxed mt-4">
 Não nos responsabilizamos por multas, juros, autuações fiscais, passivos trabalhistas ou quaisquer danos financeiros decorrentes de envios incorretos aos órgãos governamentais (eSocial, DCTFWeb, EFD-Reinf, etc.). A validação final, a interpretação da legislação e a responsabilidade técnica pelas apurações são ferramentas exclusivas do profissional assinante.
 </p>
 </div>

 <h2 className="text-xl font-bold text-slate-900 mt-10 mb-4">4. Propriedade Intelectual</h2>
 <p className="text-base text-slate-600 leading-relaxed mb-6">
 Todo o conteúdo incluído no site, como algoritmos de cálculo, design de interface, logotipos, ícones, imagens e código-fonte, é de propriedade exclusiva do Calc ou de seus fornecedores de conteúdo e protegidos pelas leis de direitos autorais internacionais e brasileiras.
 </p>

 <h2 className="text-xl font-bold text-slate-900 mt-10 mb-4">5. Planos, Pagamento e Cancelamento</h2>
 <ul className="list-disc list-inside space-y-3 text-slate-600 mb-6 ml-4">
 <li>O acesso é concedido mediante assinatura de um dos planos vigentes.</li>
 <li>A assinatura pode ser cancelada a qualquer momento diretamente pelo painel do usuário.</li>
 <li>Em caso de cancelamento, o acesso às funcionalidades e ao histórico de simulações será mantido até o fim do período já pago.</li>
 <li>Não há aplicação de multas rescisórias para cancelamentos de planos mensais.</li>
 </ul>

 <h2 className="text-xl font-bold text-slate-900 mt-10 mb-4">6. Alterações nos Termos</h2>
 <p className="text-base text-slate-600 leading-relaxed mb-10">
 O Calc reserva-se o direito de revisar estes termos de uso a qualquer momento, sem aviso prévio. Ao usar este site, você concorda em ficar vinculado à versão atual desses termos de uso.
 </p>
 </div>

 <div className="mt-12 pt-10 border-t border-slate-100 text-center">
 <p className="text-sm text-slate-400 font-medium">
 Dúvidas sobre nossos termos? <a href="mailto:suporte@calc.com" className="text-blue-600 hover:underline">Entre em contato</a>.
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 );
};

export default TermosDeUso;
