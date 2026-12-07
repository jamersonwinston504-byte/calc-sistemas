import React, { ReactNode } from 'react';

interface BrowserFrameProps {
 children: ReactNode;
 url?: string;
 className?: string;
 aspectRatio?: string;
}

const BrowserFrame: React.FC<BrowserFrameProps> = ({
 children,
 url = "www.calcsistemas.com.br",
 className = "",
 aspectRatio = "aspect-video"
}) => {
 return (
 <div className={`bg-white rounded-[24px] shadow-[0_32px_64px_-16px_rgba(0,0,0,0.2)] overflow-hidden border border-slate-200 group ${className}`}>
 {/* Barra Superior (Header Safari) */}
 <div className="bg-slate-50/80 backdrop-blur-md border-b border-slate-200 px-6 py-4 flex items-center justify-between">
 <div className="flex gap-2">
 <div className="w-3.5 h-3.5 rounded-full bg-[#FF5F57]"></div>
 <div className="w-3.5 h-3.5 rounded-full bg-[#FEBC2E]"></div>
 <div className="w-3.5 h-3.5 rounded-full bg-[#28C840]"></div>
 </div>

 {/* Barra de Endereço Fake */}
 <div className="hidden md:flex flex-1 mx-20">
 <div className="w-full bg-white border border-slate-200 py-1.5 rounded-lg flex items-center justify-center gap-2 shadow-sm">
 <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
 <span className="text-[10px] font-bold text-slate-400 ">{url}</span>
 </div>
 </div>

 <div className="flex gap-4 opacity-0 group-hover:opacity-100 transition-opacity">
 <div className="w-6 h-1 bg-slate-200 rounded-full"></div>
 </div>
 </div>

 {/* Conteúdo */}
 <div className={`${aspectRatio} overflow-hidden bg-slate-50`}>
 {children}
 </div>
 </div>
 );
};

export default BrowserFrame;
