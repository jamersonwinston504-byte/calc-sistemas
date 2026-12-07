import React from 'react';
import { Construction } from 'lucide-react';

interface PlaceholderPageProps {
  title: string;
}

const PlaceholderPage: React.FC<PlaceholderPageProps> = ({ title }) => {
  return (
    <div className="max-w-4xl space-y-10">
      <h1 className="text-3xl font-bold text-slate-900">{title}</h1>
      <div className="bg-white border border-slate-200 rounded-xl p-20 flex flex-col items-center justify-center text-center space-y-6">
        <div className="size-20 bg-slate-50 rounded-full flex items-center justify-center text-slate-300">
          <Construction size={40} />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900">Página em Construção</h2>
          <p className="text-slate-400 mt-2">Estamos trabalhando para trazer esta funcionalidade em breve.</p>
        </div>
      </div>
    </div>
  );
};

export default PlaceholderPage;
