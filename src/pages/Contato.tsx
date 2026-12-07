import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
 Mail,
 Instagram,
 Linkedin,
 ChevronLeft,
 ArrowRight,
 MessageSquare,
 Clock,
 CheckCircle2
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { Page } from '../types';

interface ContatoProps {
 onNavigate: (page: Page) => void;
 onLogin: () => void;
 onStart: () => void;
 onNavigateBack?: () => void;
}

const canaisContato = [
 {
 id: 'email',
 icon: Mail,
 label: 'E-mail',
 valor: 'contato@calcsistemas.com.br',
 descricao: 'Respondemos em até 1 dia útil.',
 gradient: 'from-blue-600 to-indigo-700',
 href: 'mailto:contato@calcsistemas.com.br',
 },
 {
 id: 'instagram',
 icon: Instagram,
 label: 'Instagram',
 valor: '@calcsistemas',
 descricao: 'Novidades, dicas e suporte rápido.',
 gradient: 'from-pink-500 to-rose-600',
 href: 'https://www.instagram.com/calcsistemas',
 },
 {
 id: 'linkedin',
 icon: Linkedin,
 label: 'LinkedIn',
 valor: 'Calc Sistemas',
 descricao: 'Conteúdo profissional e institucional.',
 gradient: 'from-blue-500 to-cyan-600',
 href: '#',
 },
];

const faqItems = [
 {
 pergunta: 'Como funciona o período de teste gratuito?',
 resposta: 'Ao criar sua conta, você tem 7 dias de acesso completo a todos os módulos sem nenhuma cobrança. Nenhum cartão é exigido para começar.'
 },
 {
 pergunta: 'Posso mudar de plano a qualquer momento?',
 resposta: 'Sim. Você pode fazer upgrade ou downgrade do seu plano a qualquer momento. A diferença é calculada pro-rata automaticamente.'
 },
 {
 pergunta: 'Os parâmetros (INSS, IRRF etc.) são atualizados automaticamente?',
 resposta: 'Sim. Todas as tabelas legais são mantidas atualizadas pela nossa equipe, sempre alinhadas com as últimas portarias e legislações.'
 },
 {
 pergunta: 'Posso exportar os relatórios com a logo do meu escritório?',
 resposta: 'Nos planos Consultor e Escritório, você pode personalizar os PDFs com a logo e o nome do seu escritório contábil.'
 },
];

const Contato: React.FC<ContatoProps> = ({ onNavigate, onLogin, onStart, onNavigateBack }) => {
 const [form, setForm] = useState({ nome: '', email: '', assunto: '', mensagem: '' });
 const [enviado, setEnviado] = useState(false);
 const [openFaq, setOpenFaq] = useState<number | null>(null);

 const handleSubmit = (e: React.FormEvent) => {
 e.preventDefault();
 setEnviado(true);
 };

 return (
 <div className="min-h-screen bg-white font-sans selection:bg-blue-100 selection:text-blue-900">
 <Navbar
 onLogin={onLogin}
 onStart={onStart}
 onNavigate={onNavigate}
 onNavigateToModules={() => onNavigate('funcionalidades')}
 />

 {/* HERO */}
 <header className="bg-slate-50 border-b border-slate-200 pt-32 pb-20 relative overflow-hidden">
 <div className="absolute top-0 right-0 w-64 h-64 bg-blue-100/30 rounded-full blur-3xl -mr-32 -mt-32 pointer-events-none" />
 <div className="absolute bottom-0 left-0 w-48 h-48 bg-purple-100/20 rounded-full blur-3xl -ml-24 -mb-24 pointer-events-none" />

 <div className="max-w-4xl mx-auto text-center px-4 relative z-10">
 <button
 onClick={() => onNavigateBack ? onNavigateBack() : onNavigate('login')}
 className="inline-flex items-center gap-2 text-slate-400 hover:text-blue-600 font-bold text-sm mb-8 transition-colors group"
 >
 <ChevronLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
 Voltar para Home
 </button>

 <motion.div
 initial={{ opacity: 0, y: 16 }}
 animate={{ opacity: 1, y: 0 }}
 transition={{ duration: 0.5 }}
 >
 <span className="inline-flex items-center bg-blue-50 text-blue-700 rounded-full px-5 py-1.5 text-xs font-bold mb-6 border border-blue-100">
 <MessageSquare size={13} className="mr-2" />
 Fale conosco
 </span>
 <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-slate-900 mb-6 leading-[1.1]">
 Estamos aqui para{' '}
 <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-blue-400">
 te ajudar
 </span>
 </h1>
 <p className="text-lg md:text-xl text-slate-500 leading-relaxed font-medium max-w-2xl mx-auto">
 Dúvidas, sugestões ou suporte técnico? Escolha o canal que preferir — nossa equipe responde com agilidade.
 </p>
 </motion.div>
 </div>
 </header>

 <main>
 {/* CANAIS DE CONTATO */}
 <section className="py-20 max-w-7xl mx-auto px-4 md:px-8">
 <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
 {canaisContato.map((canal, index) => (
 <motion.a
 key={canal.id}
 href={canal.href}
 target={canal.id !== 'email' ? '_blank' : undefined}
 rel="noreferrer"
 initial={{ opacity: 0, y: 20 }}
 whileInView={{ opacity: 1, y: 0 }}
 viewport={{ once: true }}
 transition={{ duration: 0.4, delay: index * 0.1 }}
 className="group flex flex-col bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
 >
 {/* Área visual */}
 <div className={`h-40 relative flex items-center justify-center bg-gradient-to-br ${canal.gradient}`}>
 <canal.icon size={100} className="absolute -right-3 -bottom-3 text-white/10 rotate-12 transition-transform group-hover:rotate-6 duration-500" />
 <div className="relative z-10 p-4 bg-white/10 backdrop-blur-md rounded-xl border border-white/20 shadow-lg">
 <canal.icon size={36} className="text-white" />
 </div>
 </div>

 {/* Área de texto */}
 <div className="p-8">
 <span className="text-xs font-bold text-slate-400 font-sans">{canal.label}</span>
 <h3 className="text-xl font-bold text-slate-900 mt-1 mb-2">{canal.valor}</h3>
 <p className="text-sm text-slate-500 leading-relaxed flex items-center gap-2">
 <Clock size={13} className="shrink-0 text-slate-400" />
 {canal.descricao}
 </p>
 </div>
 </motion.a>
 ))}
 </div>
 </section>

 {/* FORMULÁRIO FAQ */}
 <section className="bg-slate-50 border-t border-slate-200 py-20">
 <div className="max-w-7xl mx-auto px-4 md:px-8 grid grid-cols-1 lg:grid-cols-2 gap-16 items-start">

 {/* FORMULÁRIO */}
 <motion.div
 initial={{ opacity: 0, x: -20 }}
 whileInView={{ opacity: 1, x: 0 }}
 viewport={{ once: true }}
 transition={{ duration: 0.5 }}
 >
 <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-2">
 Envie uma mensagem
 </h2>
 <p className="text-slate-500 font-medium mb-10">
 Preencha o formulário e entraremos em contato em breve.
 </p>

 {enviado ? (
 <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-12 text-center">
 <div className="w-16 h-16 bg-emerald-500 rounded-xl flex items-center justify-center mx-auto mb-6 shadow-lg shadow-emerald-500/20">
 <CheckCircle2 size={32} className="text-white" />
 </div>
 <h3 className="text-2xl font-bold text-slate-900 mb-3">Mensagem enviada!</h3>
 <p className="text-slate-500 font-medium">
 Recebemos seu contato e responderemos em até 1 dia útil.
 </p>
 <button
 onClick={() => { setEnviado(false); setForm({ nome: '', email: '', assunto: '', mensagem: '' }); }}
 className="mt-8 text-sm font-bold text-blue-600 hover:text-blue-700 transition-colors"
 >
 Enviar outra mensagem
 </button>
 </div>
 ) : (
 <form onSubmit={handleSubmit} className="space-y-5">
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-2 ml-1">
 Nome completo
 </label>
 <input
 type="text"
 value={form.nome}
 onChange={e => setForm({ ...form, nome: e.target.value })}
 required
 placeholder="João da Silva"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-900 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 />
 </div>
 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-2 ml-1">
 E-mail
 </label>
 <input
 type="email"
 value={form.email}
 onChange={e => setForm({ ...form, email: e.target.value })}
 required
 placeholder="seu@email.com"
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-900 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 />
 </div>
 </div>

 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-2 ml-1">
 Assunto
 </label>
 <input
 type="text"
 value={form.assunto}
 onChange={e => setForm({ ...form, assunto: e.target.value })}
 required
 placeholder="Ex: Dúvida sobre planos, suporte técnico..."
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-900 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400"
 />
 </div>

 <div>
 <label className="block text-xs font-semibold text-slate-500 mb-2 ml-1">
 Mensagem
 </label>
 <textarea
 value={form.mensagem}
 onChange={e => setForm({ ...form, mensagem: e.target.value })}
 required
 rows={5}
 placeholder="Descreva sua dúvida ou solicitação..."
 className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-900 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all placeholder:text-slate-400 resize-none"
 />
 </div>

 <button
 type="submit"
 className="w-full flex justify-center items-center gap-2 py-4 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xl shadow-blue-600/25 transition-all active:scale-95"
 >
 Enviar mensagem
 <ArrowRight size={18} />
 </button>
 </form>
 )}
 </motion.div>

 {/* FAQ */}
 <motion.div
 initial={{ opacity: 0, x: 20 }}
 whileInView={{ opacity: 1, x: 0 }}
 viewport={{ once: true }}
 transition={{ duration: 0.5, delay: 0.1 }}
 >
 <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-2">
 Perguntas frequentes
 </h2>
 <p className="text-slate-500 font-medium mb-10">
 As dúvidas mais comuns dos nossos usuários.
 </p>

 <div className="space-y-3">
 {faqItems.map((item, i) => (
 <div
 key={i}
 className="bg-white border border-slate-200 rounded-xl overflow-hidden transition-all duration-300"
 >
 <button
 onClick={() => setOpenFaq(openFaq === i ? null : i)}
 className="w-full flex items-center justify-between gap-4 px-6 py-5 text-left"
 >
 <span className="text-sm font-bold text-slate-800">{item.pergunta}</span>
 <ChevronLeft
 size={18}
 className={`shrink-0 text-slate-400 transition-transform duration-300 ${openFaq === i ? '-rotate-90' : 'rotate-180'}`}
 />
 </button>
 {openFaq === i && (
 <div className="px-6 pb-5 text-sm text-slate-500 font-medium leading-relaxed border-t border-slate-100 pt-4">
 {item.resposta}
 </div>
 )}
 </div>
 ))}
 </div>
 </motion.div>
 </div>
 </section>

 {/* CTA FINAL */}
 <section className="max-w-7xl mx-auto px-4 py-16 lg:py-20">
 <div className="relative bg-slate-900 rounded-xl p-12 md:p-20 text-center overflow-hidden">
 <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600/20 rounded-full blur-[100px] -mr-48 -mt-48 pointer-events-none" />
 <div className="absolute bottom-0 left-0 w-64 h-64 bg-purple-600/10 rounded-full blur-[80px] -ml-32 -mb-32 pointer-events-none" />
 <motion.div
 initial={{ opacity: 0, y: 24 }}
 whileInView={{ opacity: 1, y: 0 }}
 viewport={{ once: true }}
 transition={{ duration: 0.6 }}
 className="relative z-10"
 >
 <h2 className="text-3xl md:text-5xl font-bold text-white mb-6 ">
 Pronto para começar?
 </h2>
 <p className="text-slate-400 text-lg mb-10 max-w-xl mx-auto leading-relaxed">
 Teste grátis por 7 dias. Sem cartão de crédito, sem burocracia.
 </p>
 <button
 onClick={onStart}
 className="bg-blue-600 hover:bg-blue-500 text-white px-12 py-5 rounded-full font-bold text-lg shadow-2xl shadow-blue-600/40 transition-all active:scale-95 inline-flex items-center gap-3 group"
 >
 Começar meu teste grátis
 <ArrowRight size={22} className="group-hover:translate-x-1 transition-transform" />
 </button>
 </motion.div>
 </div>
 </section>
 </main>

 <Footer onNavigate={onNavigate} />
 </div>
 );
};

export default Contato;

