import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Users, Briefcase, Settings, Lock } from 'lucide-react';
import PageHelp from '../components/PageHelp';
import EquipePage from './Equipe';
import DepartamentosPage from './Departamentos';
import { ProfilePage } from './ProfilePage';
import { useAuth } from '../contexts/AuthContext';
import { Page, PersonalData, OfficeData } from '../types';
import { SPRING_SNAPPY, PAGE_MOTION } from '../utils/motion';

export type EscritorioTab = 'equipe' | 'departamentos' | 'profile';

interface EscritorioPageProps {
  activeTab: EscritorioTab;
  onNavigate: (page: Page) => void;
  userPhoto: string | null;
  setUserPhoto: (img: string | null) => void;
  officeLogo: string | null;
  setOfficeLogo: (img: string | null) => void;
  personalData: PersonalData | null;
  setPersonalData: React.Dispatch<React.SetStateAction<PersonalData | null>>;
  officeData: OfficeData | null;
  setOfficeData: React.Dispatch<React.SetStateAction<OfficeData | null>>;
}

const TABS: { id: EscritorioTab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'equipe', label: 'Equipe', icon: Users },
  { id: 'departamentos', label: 'Departamentos', icon: Briefcase },
  { id: 'profile', label: 'Perfil', icon: Settings },
];

export default function EscritorioPage({
  activeTab,
  onNavigate,
  userPhoto,
  setUserPhoto,
  officeLogo,
  setOfficeLogo,
  personalData,
  setPersonalData,
  officeData,
  setOfficeData,
}: EscritorioPageProps) {
  const { isModuloBloqueado } = useAuth();

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Cabeçalho unificado do Escritório */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] font-bold tracking-tight text-[var(--m3-on-surface)]">
            Escritório
          </h1>
          <PageHelp
            title="Escritório"
            description="Centralize a gestão do seu escritório em um só lugar: cadastre colaboradores, organize departamentos e atualize os dados institucionais."
            items={[
              'Equipe: controle colaboradores, cargos e níveis de acesso ao sistema.',
              'Departamentos: organize áreas como Fiscal, Contábil, Pessoal e Societário.',
              'Perfil: mantenha logo, dados do escritório e informações pessoais atualizados.',
            ]}
          />
        </div>

        {/* Abas em pílula Liquid Glass + indicador deslizante */}
        <div
          role="tablist"
          aria-label="Seções do Escritório"
          className="m3-glass-pill inline-flex items-center gap-1 rounded-full p-1 self-start lg:self-auto overflow-x-auto max-w-full"
        >
          {TABS.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const isBlocked = isModuloBloqueado(tab.id);

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  if (isBlocked) {
                    onNavigate('pricing');
                    return;
                  }
                  onNavigate(tab.id);
                }}
                className={`relative inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-[var(--m3-on-primary-container)] font-semibold'
                    : isBlocked
                      ? 'text-slate-400 cursor-not-allowed opacity-75 font-medium'
                      : 'text-[var(--m3-on-surface-variant)] hover:text-[var(--m3-on-surface)] font-medium'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="escritorio-nav-pill"
                    transition={SPRING_SNAPPY}
                    className="m3-glass-active-pill absolute inset-0 rounded-full"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-2">
                  <Icon size={15} />
                  <span>{tab.label}</span>
                  {isBlocked && <Lock size={12} className="text-slate-400" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Conteúdo da aba ativa */}
      <AnimatePresence mode="wait">
        <motion.div key={activeTab} {...PAGE_MOTION}>
          {activeTab === 'equipe' && <EquipePage onNavigate={onNavigate} embedded />}
          {activeTab === 'departamentos' && <DepartamentosPage onNavigate={onNavigate} embedded />}
          {activeTab === 'profile' && (
            <ProfilePage
              onNavigate={onNavigate}
              userPhoto={userPhoto}
              setUserPhoto={setUserPhoto}
              officeLogo={officeLogo}
              setOfficeLogo={setOfficeLogo}
              personalData={personalData}
              setPersonalData={setPersonalData}
              officeData={officeData}
              setOfficeData={setOfficeData}
              embedded
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
