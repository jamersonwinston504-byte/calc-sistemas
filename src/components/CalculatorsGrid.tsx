import React from 'react';
import { Page, ReportData } from '../types';
import { PainelPessoal } from './PainelPessoal';
import { PainelGestao } from './PainelGestao';
import { PainelFiscal } from './PainelFiscal';

interface CalculatorsGridProps {
  onNavigate: (page: Page, data?: ReportData) => void;
  filter: string | null;
  lockedPessoal?: boolean;
  lockedFiscal?: boolean;
  lockedGestao?: boolean;
  onBloqueado?: () => void;
}

export default function CalculatorsGrid({ 
  onNavigate, 
  filter, 
  lockedPessoal, 
  lockedFiscal, 
  lockedGestao, 
  onBloqueado 
}: CalculatorsGridProps) {
  const categories = [
    { id: 'pessoal', label: 'Pessoal', icon: 'groups' },
    { id: 'fiscal', label: 'Fiscal', icon: 'receipt' },
    { id: 'gestao', label: 'Gestão & Contábil', icon: 'account_balance' },
  ].filter(cat => !filter || cat.id === filter);

  return (
    <div className="max-w-6xl space-y-16">
      <div className="mb-10">
        <h2 className="text-2xl font-bold text-slate-900 mb-2">Calculadoras Contábeis</h2>
        <p className="text-slate-500 text-sm max-w-2xl">Simplifique processos complexos com nossas ferramentas de alta precisão técnica.</p>
      </div>

      {categories.map(cat => (
        cat.id === 'pessoal' ? (
          <PainelPessoal key={cat.id} onNavigate={onNavigate as (page: string) => void} locked={lockedPessoal} onBloqueado={onBloqueado} />
        ) : cat.id === 'gestao' ? (
          <PainelGestao key={cat.id} onNavigate={onNavigate as (page: string) => void} locked={lockedGestao} onBloqueado={onBloqueado} />
        ) : cat.id === 'fiscal' ? (
          <PainelFiscal key={cat.id} onNavigate={onNavigate as (page: string) => void} locked={lockedFiscal} onBloqueado={onBloqueado} />
        ) : null
      ))}
    </div>
  );
}
