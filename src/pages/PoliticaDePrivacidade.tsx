import React from 'react';
import { ChevronLeft, Lock } from 'lucide-react';
import Navbar from '../components/Navbar';
import { Page } from '../types';

interface PoliticaDePrivacidadeProps {
 onNavigateBack: () => void;
 onNavigate: (page: Page) => void;
 onLogin: () => void;
 onStart: () => void;
}

const PoliticaDePrivacidade: React.FC<PoliticaDePrivacidadeProps> = ({ onNavigateBack, onNavigate, onLogin, onStart }) => {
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
 <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center text-emerald-600">
 <Lock size={20} />
 </div>
 <h1 className="text-3xl md:text-4xl font-bold text-slate-900 ">
 Política de Privacidade
 </h1>
 </div>

 <div className="text-sm text-slate-500 font-medium mb-12 pb-6 border-b border-slate-100">
 Última atualização: 12 de Março de 2026
 </div>

 <div className="prose prose-slate max-w-none">
 <h2 className="text-xl font-bold text-slate-900 mt-10 mb-4">1. Compromisso com a LGPD</h2>
 <p className="text-base text-slate-600 leading-relaxed mb-6">
 Privacidade e segurança são pilares fundamentais do Calc. Tratamos todos os dados coletados com o mais alto padrão de segurança e em estrita conformidade com a <strong>Lei Geral de Proteção de Dados (Lei nº 13.709/2018)</strong>. Nosso objetivo é garantir que seus dados e os dados de seus clientes estejam protegidos sob as melhores práticas de governança digital.
 </p>

 <h2 className="text-xl font-bold text-slate-900 mt-10 mb-4">2. Coleta de Dados</h2>
 <p className="text-base text-slate-600 leading-relaxed mb-4">
 Coletamos apenas as informações estritamente necessárias para a prestação do serviço e melhoria da sua experiência:
 </p>
 <ul className="list-disc list-inside space-y-3 text-slate-600 mb-6 ml-4">
 <li><strong>Dados de Cadastro:</strong> Nome, e-mail, senha criptografada e dados de faturamento.</li>
 <li><strong>Dados de Simulação:</strong> Informações inseridas nos calculadores (ex: salários, datas, CNPJ de empresas para relatórios).</li>
 <li><strong>Dados de Acesso:</strong> Endereço IP, tipo de navegador e páginas visitadas para fins de segurança e suporte técnico.</li>
 </ul>

 <h2 className="text-xl font-bold text-slate-900 mt-10 mb-4">3. Armazenamento e Segurança</h2>
 <p className="text-base text-slate-600 leading-relaxed mb-6">
 Utilizamos tecnologia de nuvem (Cloud Computing) de última geração com criptografia de ponta a ponta. Os dados inseridos em simulações são isolados e protegidos contra acessos não autorizados.
 </p>
 <div className="bg-emerald-50 border-l-4 border-emerald-400 p-6 mb-8 rounded-r-2xl text-emerald-900">
 <strong>Garantia de Confidencialidade:</strong> O Calc não vende, não aluga e não compartilha dados de usuários ou de simulações com terceiros sob nenhuma hipótese, exceto por ordem judicial explícita.
 </div>

 <h2 className="text-xl font-bold text-slate-900 mt-10 mb-4">4. Direitos do Usuário</h2>
 <p className="text-base text-slate-600 leading-relaxed mb-4">
 Em conformidade com a LGPD, você possui os seguintes direitos:
 </p>
 <ul className="list-disc list-inside space-y-3 text-slate-600 mb-6 ml-4">
 <li>Confirmação da existência de tratamento de dados.</li>
 <li>Acesso aos seus dados.</li>
 <li>Correção de dados incompletos ou inexatos.</li>
 <li><strong>Exclusão Permanente:</strong> Você pode solicitar a exclusão de sua conta e de todo o histórico de simulações diretamente no painel de configurações. Uma vez excluídos, os dados não podem ser recuperados.</li>
 </ul>

 <h2 className="text-xl font-bold text-slate-900 mt-10 mb-4">5. Cookies e Tecnologias de Rastreamento</h2>
 <p className="text-base text-slate-600 leading-relaxed mb-10">
 Usamos cookies essenciais para manter você conectado ao sistema. Cookies analíticos podem ser usados para entender como os usuários interagem com a plataforma, visando melhorias constantes de UX/UI.
 </p>
 </div>

 <div className="mt-12 pt-10 border-t border-slate-100 text-center">
 <p className="text-sm text-slate-400 font-medium">
 Preocupado com sua privacidade? <a href="mailto:privacidade@calc.com" className="text-emerald-600 hover:underline">Fale com nosso DPO</a>.
 </p>
 </div>
 </div>
 </div>
 </div>
 </div>
 );
};

export default PoliticaDePrivacidade;
