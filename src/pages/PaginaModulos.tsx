import React from 'react';
import { motion } from 'motion/react';
import {
 Users,
 Receipt,
 BarChart3,
 CheckCircle2,
 ArrowRight,
 ChevronLeft,
 Shield,
 TrendingDown,
 LineChart,
 Clock,
 FileText,
 DollarSign,
} from 'lucide-react';
import { Page } from '../types';

import Footer from '../components/Footer';
import Navbar from '../components/Navbar';
import BrowserFrame from '../components/BrowserFrame';

// Cores dos módulos (alinhadas com o sistema)
const CORES = {
 pessoal: { accent: '#DC2626', bg: '#FEF2F2', light: '#FEF2F2', border: '#FECACA', text: '#991B1B' },
 fiscal: { accent: '#16A34A', bg: '#DCFCE7', light: '#F0FDF4', border: '#BBF7D0', text: '#14532D' },
 gestao: { accent: '#7C3AED', bg: '#EDE9FE', light: '#F5F3FF', border: '#DDD6FE', text: '#4C1D95' },
};

// Estrutura de Dados para o Arsenal Completo
const ferramentasPessoal = [
 "Salário Líquido",
 "IRRF Mensal",
 "Valor da Hora Trabalhada (e Extra)",
 "FGTS e Multa",
 "Provisão de 13° e Férias",
 "IRPF Anual Completo",
 "Férias e Abono",
 "Rescisão Trabalhista",
 "Custo Real de Funcionário",
 "Estabilidade Provisória",
];

const ferramentasFiscal = [
 "Planejamento Tributário Anual",
 "Simples Nacional (Anexos)",
 "Simples vs. Lucro Presumido",
 "Lucro Presumido Trimestral",
 "Imposto Sobre Serviços (ISS)",
 "ICMS Normal",
 "Diferencial de Alíquota (DIFAL)",
 "Antecipação de ICMS-AL",
 "ICMS-ST com MVA",
 "Lucro Real Trimestral",
];

const ferramentasGestao = [
 "Ciclo Financeiro e Operacional",
 "Custo de Capital (Ki e Ke / WACC)",
 "Lucratividade (DRE Gerencial)",
 "Ponto de Equilíbrio (Break-even)",
 "Precificação Ideal (Markup)",
 "Liquidez Geral",
 "Liquidez Corrente",
 "Liquidez Seca",
 "Liquidez Imediata",
 "Depreciação de Ativos",
 "Análise de Capital de Giro",
];

interface PaginaModulosProps {
 onNavigateBack: () => void;
 onNavigateToPricing: () => void;
 onNavigate: (page: Page) => void;
 onLogin: () => void;
 onStart: () => void;
}

const PaginaModulos: React.FC<PaginaModulosProps> = ({
 onNavigateBack,
 onNavigateToPricing,
 onNavigate,
 onLogin,
 onStart
}) => {
 return (
 <div className="min-h-screen bg-white font-sans selection:bg-blue-100 selection:text-blue-900">
 <Navbar
 onLogin={onLogin}
 onStart={onStart}
 onNavigate={onNavigate}
 onNavigateToModules={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
 />

 {/* 1. CABEÇALHO (Hero Simples) */}
 <header style={{
 background: 'linear-gradient(150deg, #FFFFFF 0%, #F0F7FF 60%, #EBF3FF 100%)',
 borderBottom: '1px solid #E2E8F0',
 paddingTop: '8rem',
 paddingBottom: '5rem',
 position: 'relative',
 overflow: 'hidden',
 textAlign: 'center',
 }}>
 {/* Blob decorativo */}
 <div style={{
 position: 'absolute', borderRadius: '50%', pointerEvents: 'none',
 filter: 'blur(80px)', width: '500px', height: '500px',
 background: 'radial-gradient(circle, rgba(37,99,235,0.07) 0%, transparent 70%)',
 top: '-200px', right: '-100px',
 }} />

 <div className="max-w-4xl mx-auto px-4 relative" style={{ zIndex: 1 }}>
 <button
 onClick={onNavigateBack}
 className="inline-flex items-center gap-2 font-bold text-sm mb-8 transition-colors group"
 style={{ color: '#94A3B8', background: 'none', border: 'none', cursor: 'pointer' }}
 onMouseEnter={e => (e.currentTarget.style.color = '#2563EB')}
 onMouseLeave={e => (e.currentTarget.style.color = '#94A3B8')}
 >
 <ChevronLeft size={18} />
 Voltar para Home
 </button>

 <div style={{
 display: 'inline-flex', alignItems: 'center', gap: '0.375rem',
 background: '#EFF6FF', color: '#2563EB',
 fontSize: '0.72rem', fontWeight: 700,
 padding: '0.35rem 0.875rem', borderRadius: '9999px',
 letterSpacing: '0.06em', textTransform: '',
 marginBottom: '1.25rem',
 }}>
 Plataforma Calc
 </div>

 <h1 style={{
 fontSize: 'clamp(2rem, 5vw, 3.5rem)',
 fontWeight: 900,
 color: '#0F172A',
 letterSpacing: '-0.04em',
 lineHeight: 1.1,
 marginBottom: '1.25rem',
 }}>
 Nossos Módulos e Ferramentas
 </h1>
 <p style={{ fontSize: '1.1rem', color: '#475569', lineHeight: 1.75, maxWidth: '560px', margin: '0 auto' }}>
 Descubra como o Calc automatiza o trabalho pesado para você focar em entregar consultoria estratégica de alto valor.
 </p>
 </div>
 </header>

 <main>
 {/* 2. DEPARTAMENTO PESSOAL */}
 <section style={{ padding: '6rem 2rem' }}>
 <div style={{ maxWidth: '1280px', margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5rem', alignItems: 'center' }} className="modulo-grid">
 {/* Lado da Imagem */}
 <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}>
 <BrowserFrame aspectRatio="aspect-auto">
 <img src="/mockup-pessoal.png" alt="Módulo Pessoal" className="w-full h-auto object-cover" />
 </BrowserFrame>
 </motion.div>

 {/* Lado do Texto */}
 <motion.div initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
 <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '1.5rem' }}>
 <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: CORES.pessoal.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: CORES.pessoal.accent }}>
 <Users size={20} />
 </div>
 <span style={{ background: CORES.pessoal.bg, color: CORES.pessoal.text, border: `1px solid ${CORES.pessoal.border}`, fontSize: '0.72rem', fontWeight: 700, padding: '0.3rem 0.875rem', borderRadius: '9999px', letterSpacing: '0.08em', textTransform: '' }}>
 Pessoal & Folha
 </span>
 </div>
 <h2 style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.75rem)', fontWeight: 900, color: '#0F172A', letterSpacing: '-0.04em', lineHeight: 1.12, marginBottom: '1rem' }}>
 Segurança jurídica em cada cálculo trabalhista
 </h2>
 <p style={{ fontSize: '1.05rem', color: '#475569', lineHeight: 1.75, marginBottom: '2rem' }}>
 Automatize rotinas complexas de DP e evite passivos trabalhistas com calculadoras atualizadas pelas últimas portarias da CLT. Calcule com precisão e entregue consultoria de alto valor.
 </p>

 {/* Cards de vantagens */}
 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem', width: '100%', marginBottom: '2rem' }}>
 {[
 { icon: <Shield size={16} />, title: 'Blindagem jurídica', desc: 'Cálculos atualizados com CLT e legislação vigente' },
 { icon: <Clock size={16} />, title: 'Economize horas', desc: 'Rescisões e férias calculadas em segundos' },
 { icon: <FileText size={16} />, title: 'Relatórios com sua marca', desc: 'PDF profissional com logo do seu escritório' },
 { icon: <DollarSign size={16} />, title: 'Custo real do funcionário', desc: 'Encargos, FGTS e provisões automaticamente' },
 ].map((v, i) => (
 <div key={i} style={{ background: CORES.pessoal.light, border: `1px solid ${CORES.pessoal.border}`, borderRadius: '12px', padding: '1rem', display: 'flex', gap: '0.625rem', alignItems: 'flex-start' }}>
 <div style={{ color: CORES.pessoal.accent, marginTop: '2px', flexShrink: 0 }}>{v.icon}</div>
 <div>
 <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0F172A', marginBottom: '0.2rem' }}>{v.title}</div>
 <div style={{ fontSize: '0.75rem', color: '#64748B', lineHeight: 1.5 }}>{v.desc}</div>
 </div>
 </div>
 ))}
 </div>

 <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
 {['Rescisão Trabalhista', 'Férias e Abono', 'FGTS e Multa', 'Salário Líquido', 'Hora Extra', 'Estabilidade Provisória'].map((tag) => (
 <span key={tag} style={{ background: CORES.pessoal.bg, color: CORES.pessoal.text, border: `1px solid ${CORES.pessoal.border}`, fontSize: '0.75rem', fontWeight: 600, padding: '0.25rem 0.75rem', borderRadius: '9999px' }}>{tag}</span>
 ))}
 </div>
 </motion.div>
 </div>
 </section>

 {/* 3. FISCAL E TRIBUTÁRIO */}
 <section style={{ background: '#F8FAFC', borderTop: '1px solid #E2E8F0', borderBottom: '1px solid #E2E8F0', padding: '6rem 2rem' }}>
 <div style={{ maxWidth: '1280px', margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5rem', alignItems: 'center' }} className="modulo-grid">
 {/* Texto à esquerda */}
 <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
 <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '1.5rem' }}>
 <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: CORES.fiscal.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: CORES.fiscal.accent }}>
 <Receipt size={20} />
 </div>
 <span style={{ background: CORES.fiscal.bg, color: CORES.fiscal.text, border: `1px solid ${CORES.fiscal.border}`, fontSize: '0.72rem', fontWeight: 700, padding: '0.3rem 0.875rem', borderRadius: '9999px', letterSpacing: '0.08em', textTransform: '' }}>
 Fiscal & Tributário
 </span>
 </div>
 <h2 style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.75rem)', fontWeight: 900, color: '#0F172A', letterSpacing: '-0.04em', lineHeight: 1.12, marginBottom: '1rem' }}>
 Planejamento tributário que gera economia real
 </h2>
 <p style={{ fontSize: '1.05rem', color: '#475569', lineHeight: 1.75, marginBottom: '2rem' }}>
 Mostre o valor da sua contabilidade reduzindo a carga tributária do seu cliente com simulações precisas e comparativos visuais entre regimes.
 </p>

 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem', width: '100%', marginBottom: '2rem' }}>
 {[
 { icon: <TrendingDown size={16} />, title: 'Reduza tributos', desc: 'Compare Simples, Presumido e Real lado a lado' },
 { icon: <LineChart size={16} />, title: 'Planejamento anual', desc: 'Projeções tributárias para o ano inteiro' },
 { icon: <Receipt size={16} />, title: 'Todos os impostos', desc: 'ISS, ICMS, DIFAL, PIS, COFINS e mais' },
 { icon: <Shield size={16} />, title: 'Sem erros de cálculo', desc: 'Alíquotas e tabelas sempre atualizadas' },
 ].map((v, i) => (
 <div key={i} style={{ background: CORES.fiscal.light, border: `1px solid ${CORES.fiscal.border}`, borderRadius: '12px', padding: '1rem', display: 'flex', gap: '0.625rem', alignItems: 'flex-start' }}>
 <div style={{ color: CORES.fiscal.accent, marginTop: '2px', flexShrink: 0 }}>{v.icon}</div>
 <div>
 <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0F172A', marginBottom: '0.2rem' }}>{v.title}</div>
 <div style={{ fontSize: '0.75rem', color: '#64748B', lineHeight: 1.5 }}>{v.desc}</div>
 </div>
 </div>
 ))}
 </div>

 <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
 {['Simples Nacional', 'Lucro Presumido', 'DIFAL', 'ICMS-ST', 'ISS', 'Planejamento Anual'].map((tag) => (
 <span key={tag} style={{ background: CORES.fiscal.bg, color: CORES.fiscal.text, border: `1px solid ${CORES.fiscal.border}`, fontSize: '0.75rem', fontWeight: 600, padding: '0.25rem 0.75rem', borderRadius: '9999px' }}>{tag}</span>
 ))}
 </div>
 </motion.div>

 {/* Imagem à direita */}
 <motion.div initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}>
 <BrowserFrame aspectRatio="aspect-auto">
 <img src="/mockup-fiscal.png" alt="Módulo Fiscal" className="w-full h-auto object-cover" />
 </BrowserFrame>
 </motion.div>
 </div>
 </section>

 {/* 4. GESTÃO FINANCEIRA */}
 <section style={{ padding: '6rem 2rem' }}>
 <div style={{ maxWidth: '1280px', margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5rem', alignItems: 'center' }} className="modulo-grid">
 {/* Imagem à esquerda */}
 <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}>
 <BrowserFrame aspectRatio="aspect-auto">
 <img src="/mockup-gestao.png" alt="Módulo Gestão" className="w-full h-auto object-cover" />
 </BrowserFrame>
 </motion.div>

 {/* Lado do Texto */}
 <motion.div initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
 <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '1.5rem' }}>
 <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: CORES.gestao.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: CORES.gestao.accent }}>
 <BarChart3 size={20} />
 </div>
 <span style={{ background: CORES.gestao.bg, color: CORES.gestao.text, border: `1px solid ${CORES.gestao.border}`, fontSize: '0.72rem', fontWeight: 700, padding: '0.3rem 0.875rem', borderRadius: '9999px', letterSpacing: '0.08em', textTransform: '' }}>
 Gestão & Contábil
 </span>
 </div>
 <h2 style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.75rem)', fontWeight: 900, color: '#0F172A', letterSpacing: '-0.04em', lineHeight: 1.12, marginBottom: '1rem' }}>
 Transforme dados em consultoria financeira
 </h2>
 <p style={{ fontSize: '1.05rem', color: '#475569', lineHeight: 1.75, marginBottom: '2rem' }}>
 Entregue análises que os empresários realmente entendem. Avalie a saúde financeira, defina preços estratégicos e mostre o ponto de equilíbrio de forma clara.
 </p>

 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem', width: '100%', marginBottom: '2rem' }}>
 {[
 { icon: <LineChart size={16} />, title: 'DRE Gerencial', desc: 'Lucratividade e resultado em tempo real' },
 { icon: <TrendingDown size={16} />, title: 'Break-even', desc: 'Ponto de equilíbrio com gráfico visual' },
 { icon: <DollarSign size={16} />, title: 'Precificação (Markup)', desc: 'Preço ideal com margem protegida' },
 { icon: <BarChart3 size={16} />, title: 'Capital de giro', desc: 'Necessidade de capital e saldo de tesouraria' },
 ].map((v, i) => (
 <div key={i} style={{ background: CORES.gestao.light, border: `1px solid ${CORES.gestao.border}`, borderRadius: '12px', padding: '1rem', display: 'flex', gap: '0.625rem', alignItems: 'flex-start' }}>
 <div style={{ color: CORES.gestao.accent, marginTop: '2px', flexShrink: 0 }}>{v.icon}</div>
 <div>
 <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#0F172A', marginBottom: '0.2rem' }}>{v.title}</div>
 <div style={{ fontSize: '0.75rem', color: '#64748B', lineHeight: 1.5 }}>{v.desc}</div>
 </div>
 </div>
 ))}
 </div>

 <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
 {['DRE Gerencial', 'Liquidez', 'Break-even', 'Markup', 'Capital de Giro', 'WACC'].map((tag) => (
 <span key={tag} style={{ background: CORES.gestao.bg, color: CORES.gestao.text, border: `1px solid ${CORES.gestao.border}`, fontSize: '0.75rem', fontWeight: 600, padding: '0.25rem 0.75rem', borderRadius: '9999px' }}>{tag}</span>
 ))}
 </div>
 </motion.div>
 </div>
 </section>

 {/* ARSENAL COMPLETO */}
 <section style={{ background: '#F8FAFC', padding: '6rem 2rem', borderTop: '1px solid #E2E8F0' }}>
 <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
 <div style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
 <div style={{ display: 'inline-flex', alignItems: 'center', background: '#F1F5F9', color: '#475569', fontSize: '0.72rem', fontWeight: 700, padding: '0.35rem 0.875rem', borderRadius: '9999px', letterSpacing: '0.06em', textTransform: '' as const, marginBottom: '1rem' }}>
 Arsenal Completo
 </div>
 <h2 style={{ fontSize: 'clamp(1.75rem, 3.5vw, 2.75rem)', fontWeight: 900, color: '#0F172A', letterSpacing: '-0.04em', lineHeight: 1.12, marginBottom: '0.875rem' }}>
 Mais de 30 calculadoras prontas para usar
 </h2>
 <p style={{ fontSize: '1.075rem', color: '#475569', lineHeight: 1.7, maxWidth: '520px', margin: '0 auto' }}>
 Cada ferramenta foi projetada para acelerar sua rotina e elevar o nível de consultoria que você entrega.
 </p>
 </div>

 <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.5rem' }} className="arsenal-grid">
 {[
 { title: 'Pessoal e Folha', icon: <Users size={20} />, items: ferramentasPessoal, ...CORES.pessoal },
 { title: 'Fiscal e Tributário', icon: <Receipt size={20} />, items: ferramentasFiscal, ...CORES.fiscal },
 { title: 'Gestão e Contábil', icon: <BarChart3 size={20} />, items: ferramentasGestao, ...CORES.gestao },
 ].map(({ title, icon, items, accent, bg, border }) => (
 <div key={title} style={{ background: 'white', border: `1.5px solid #E2E8F0`, borderRadius: '12px', padding: '2rem', transition: 'all 350ms' }}
 onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.borderColor = accent; (e.currentTarget as HTMLDivElement).style.boxShadow = `0 12px 40px ${accent}18`; (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-4px)'; }}
 onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.borderColor = '#E2E8F0'; (e.currentTarget as HTMLDivElement).style.boxShadow = 'none'; (e.currentTarget as HTMLDivElement).style.transform = 'none'; }}
 >
 <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
 <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: accent, flexShrink: 0 }}>
 {icon}
 </div>
 <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#0F172A', letterSpacing: '-0.02em' }}>{title}</h3>
 </div>
 <ul style={{ listStyle: 'none', padding: 0, display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
 {items.map((item, i) => (
 <li key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
 <CheckCircle2 size={15} style={{ color: accent, flexShrink: 0 }} />
 <span style={{ fontSize: '0.875rem', color: '#475569', fontWeight: 500 }}>{item}</span>
 </li>
 ))}
 </ul>
 </div>
 ))}
 </div>
 </div>
 <style>{`
 @media(max-width:900px){.arsenal-grid{grid-template-columns:1fr!important;}}
 @media(max-width:768px){.modulo-grid{grid-template-columns:1fr!important;}}
 `}</style>
 </section>

 {/* 5. CTA FINAL */}
 <section style={{ padding: '6rem 2.5rem', background: '#F8FAFC' }}>
 <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
 <div style={{
 background: '#0F172A',
 borderRadius: '12px',
 padding: 'clamp(3rem, 5vw, 5.5rem) clamp(1.5rem, 4vw, 4rem)',
 textAlign: 'center',
 position: 'relative',
 overflow: 'hidden',
 }}>
 {/* Blobs */}
 <div style={{ position: 'absolute', borderRadius: '50%', pointerEvents: 'none', filter: 'blur(80px)', width: '500px', height: '500px', background: 'radial-gradient(circle, rgba(37,99,235,0.22) 0%, transparent 65%)', top: '-150px', right: '-80px' }} />
 <div style={{ position: 'absolute', borderRadius: '50%', pointerEvents: 'none', filter: 'blur(80px)', width: '350px', height: '350px', background: 'radial-gradient(circle, rgba(99,102,241,0.15) 0%, transparent 65%)', bottom: '-100px', left: '-60px' }} />

 <div style={{
 display: 'inline-flex', alignItems: 'center',
 background: 'rgba(37,99,235,0.15)', color: '#93C5FD',
 fontSize: '0.72rem', fontWeight: 700,
 padding: '0.35rem 0.875rem', borderRadius: '9999px',
 letterSpacing: '0.06em', textTransform: '',
 marginBottom: '1.25rem', position: 'relative', zIndex: 1,
 }}>
 Comece hoje
 </div>

 <h2 style={{
 fontSize: 'clamp(1.75rem, 4vw, 3rem)',
 fontWeight: 900, color: 'white',
 letterSpacing: '-0.04em', lineHeight: 1.18,
 marginBottom: '1rem', position: 'relative', zIndex: 1,
 }}>
 Leve essas ferramentas para<br />o seu escritório hoje mesmo.
 </h2>

 <p style={{ color: '#94A3B8', fontSize: '1.05rem', maxWidth: '440px', margin: '0 auto 2.5rem', lineHeight: 1.7, position: 'relative', zIndex: 1 }}>
 7 dias grátis, sem cartão de crédito. Cancele quando quiser.
 </p>

 <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap', position: 'relative', zIndex: 1 }}>
 <button
 onClick={onNavigateToPricing}
 style={{
 background: 'white', color: '#0F172A',
 fontWeight: 800, fontSize: '0.975rem',
 padding: '0.9rem 2rem', borderRadius: '8px',
 border: 'none', cursor: 'pointer',
 display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
 transition: 'all 250ms',
 fontFamily: 'inherit',
 }}
 onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 10px 24px rgba(0,0,0,0.2)'; }}
 onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = 'none'; }}
 >
 Ver Planos e Assinaturas
 <ArrowRight size={18} />
 </button>
 </div>

 <p style={{ marginTop: '1.5rem', fontSize: '0.8rem', color: '#475569', position: 'relative', zIndex: 1 }}>
 <span style={{ margin: '0 0.75rem' }}>✓ Sem cartão de crédito</span>
 <span style={{ margin: '0 0.75rem' }}>✓ Cancele quando quiser</span>
 <span style={{ margin: '0 0.75rem' }}>✓ 7 dias grátis</span>
 </p>
 </div>
 </div>
 </section>
 </main>

 {/* FOOTER GLOBAL PREMIUM */}
 <Footer onNavigate={onNavigate} />
 </div>
 );
};

export default PaginaModulos;
