import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import BrowserFrame from './BrowserFrame';

const screens = [
 {
 id: 'pessoal',
 url: 'app.calcsistemas.com.br',
 image: '/mockup-pessoal.png',
 title: 'Módulo Pessoal'
 },
 {
 id: 'fiscal',
 url: 'app.calcsistemas.com.br',
 image: '/mockup-fiscal.png',
 title: 'Módulo Fiscal'
 },
 {
 id: 'gestao',
 url: 'app.calcsistemas.com.br',
 image: '/mockup-gestao.png',
 title: 'Módulo de Gestão'
 }
];

const AnimatedScreensCarousel: React.FC = () => {
 const [index, setIndex] = useState(0);

 useEffect(() => {
 const timer = setInterval(() => {
 setIndex((prev) => (prev + 1) % screens.length);
 }, 5000);
 return () => clearInterval(timer);
 }, []);

 const getPosition = (idx: number) => {
 const diff = (idx - index + screens.length) % screens.length;

 if (diff === 0) return 'center';
 if (diff === 1) return 'right';
 return 'left';
 };

 const variants = {
 center: {
 x: '0%',
 scale: 1,
 zIndex: 30,
 opacity: 1,
 rotateY: 0,
 filter: 'blur(0px)',
 },
 right: {
 x: '40%',
 scale: 0.8,
 zIndex: 20,
 opacity: 0.6,
 rotateY: -15,
 filter: 'blur(2px)',
 },
 left: {
 x: '-40%',
 scale: 0.8,
 zIndex: 20,
 opacity: 0.6,
 rotateY: 15,
 filter: 'blur(2px)',
 },
 };

 return (
 <div className="relative w-full max-w-6xl mx-auto h-[400px] md:h-[600px] perspective-1000 flex items-center justify-center py-10 px-4 mt-8 mb-8 z-10">
 <div className="relative w-full h-full flex items-center justify-center">
 {screens.map((screen, idx) => {
 const position = getPosition(idx);

 return (
 <motion.div
 key={screen.id}
 initial={false}
 animate={position}
 variants={variants}
 transition={{
 type: 'spring',
 stiffness: 300,
 damping: 30,
 }}
 style={{ position: 'absolute' }}
 className="w-full max-w-4xl"
 >
 <BrowserFrame url={screen.url} aspectRatio="aspect-auto">
 <div className="relative group">
 <img
 src={screen.image}
 alt={screen.title}
 className="w-full h-auto object-cover object-left-top transition-transform duration-700 group-hover:scale-105"
 />
 <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
 </div>
 </BrowserFrame>

 {/* Reflixo ou sombra adicional no centro */}
 {position === 'center' && (
 <motion.div
 initial={{ opacity: 0 }}
 animate={{ opacity: 1 }}
 className="absolute -inset-x-20 -inset-y-20 bg-blue-600/5 blur-[100px] -z-10 rounded-full"
 />
 )}
 </motion.div>
 );
 })}
 </div>

 {/* Indicadores */}
 <div className="absolute -bottom-10 left-1/2 -translate-x-1/2 flex gap-3 z-40">
 {screens.map((_, i) => (
 <button
 key={i}
 onClick={() => setIndex(i)}
 className={`h-2 transition-all duration-500 rounded-full ${index === i ? 'w-8 bg-blue-600' : 'w-2 bg-slate-300 hover:bg-slate-400'
 }`}
 />
 ))}
 </div>
 </div>
 );
};

export default AnimatedScreensCarousel;
