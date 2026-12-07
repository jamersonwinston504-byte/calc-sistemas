import React from 'react';
import { motion } from 'motion/react';
import { 
 FileText, 
 Cloud, 
 FileSpreadsheet, 
 RefreshCw, 
 Users, 
 Zap 
} from 'lucide-react';

const globalFeatures = [
 {
 id: 'reports',
 title: 'Relatórios White-Label',
 description: 'Entregue PDFs profissionais com a logo do seu escritório. Pareça gigante para o seu cliente.',
 gradient: 'from-blue-600 to-indigo-700',
 icon: FileText
 },
 {
 id: 'cloud',
 title: 'Histórico em Nuvem Segura',
 description: 'Nunca mais perca uma memória de cálculo. Tudo fica salvo, organizado por cliente e acessível de qualquer lugar.',
 gradient: 'from-emerald-400 to-teal-600',
 icon: Cloud
 },
 {
 id: 'export',
 title: 'Exportação para Excel (XLSX)',
 description: 'Leve seus dados além. Exporte memórias de cálculo completas em XLSX ou CSV para integrações rápidas ou auditorias internas.',
 gradient: 'from-violet-600 to-purple-800',
 icon: FileSpreadsheet
 },
 {
 id: 'updates',
 title: 'Parâmetros Atualizados',
 description: 'Tabelas de INSS, IRRF, Salário Mínimo e alíquotas atualizadas automaticamente pelo sistema. Zero risco de erro.',
 gradient: 'from-amber-400 to-orange-500',
 icon: RefreshCw
 },
 {
 id: 'team',
 title: 'Múltiplos Usuários',
 description: 'Adicione seus colaboradores, controle quem tem acesso a quais módulos e acompanhe a produtividade do time.',
 gradient: 'from-pink-500 to-rose-600',
 icon: Users
 },
 {
 id: 'speed',
 title: 'Produtividade Extrema',
 description: 'Reduza de horas para minutos o tempo gasto em apurações complexas. Faça mais com a mesma equipe.',
 gradient: 'from-cyan-500 to-blue-500',
 icon: Zap
 }
];

const GlobalFeatures: React.FC = () => {
 return (
 <section className="pt-8 pb-16 bg-white overflow-hidden">
 <div className="max-w-7xl mx-auto px-4 sm:px-6">
 {/* Header */}
 <div className="text-center mb-12">
 <motion.span 
 initial={{ opacity: 0, y: 10 }}
 whileInView={{ opacity: 1, y: 0 }}
 viewport={{ once: true }}
 className="inline-block px-4 py-1.5 rounded-full bg-blue-50 text-blue-600 font-bold text-xs mb-6"
 >
 Funcionalidades
 </motion.span>
 <motion.h2 
 initial={{ opacity: 0, y: 10 }}
 whileInView={{ opacity: 1, y: 0 }}
 viewport={{ once: true }}
 transition={{ delay: 0.1 }}
 className="text-3xl md:text-5xl font-bold text-slate-900 mb-4"
 >
 Da planilha manual à automação contábil
 </motion.h2>
 <motion.p 
 initial={{ opacity: 0, y: 10 }}
 whileInView={{ opacity: 1, y: 0 }}
 viewport={{ once: true }}
 transition={{ delay: 0.2 }}
 className="text-lg text-slate-500 max-w-2xl mx-auto"
 >
 Não dependa de arquivos soltos, e-mails e calculadoras antigas que tornam a operação lenta e arriscada.
 </motion.p>
 </div>

 {/* Grid */}
 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
 {globalFeatures.map((feature, index) => (
 <motion.div
 key={feature.id}
 initial={{ opacity: 0, y: 20 }}
 whileInView={{ opacity: 1, y: 0 }}
 viewport={{ once: true }}
 transition={{ delay: index * 0.1 }}
 className="flex flex-col bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1 group"
 >
 {/* Visual Area (Topo) */}
 <div className={`h-48 relative overflow-hidden flex items-center justify-center p-6 bg-gradient-to-br ${feature.gradient}`}>
 {/* Background Abstract Icon */}
 <feature.icon 
 size={120} 
 className="absolute -right-4 -bottom-4 text-white/10 rotate-12 transform transition-transform group-hover:rotate-6 duration-500" 
 />
 
 {/* Main Icon */}
 <div className="relative z-10 p-4 bg-white/10 backdrop-blur-md rounded-xl border border-white/20 shadow-lg">
 <feature.icon size={40} className="text-white" />
 </div>
 </div>

 {/* Text Area (Base) */}
 <div className="p-8 flex flex-col gap-2">
 <h3 className="text-xl font-bold text-slate-900">
 {feature.title}
 </h3>
 <p className="text-sm text-slate-600 leading-relaxed">
 {feature.description}
 </p>
 </div>
 </motion.div>
 ))}
 </div>
 </div>
 </section>
 );
};

export default GlobalFeatures;
