import { useState, useEffect } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import {
  Building2, Phone, Mail, Globe, MapPin,
  MessageCircle, ArrowLeft, Users, LogOut,
} from 'lucide-react';
import { auth } from '../services/firebase';
import { signOut } from 'firebase/auth';
import type { PageName, FuncionarioPortal } from '../types';
import { formatCep } from '../utils/portalFormatters';

interface MeuContadorProps {
  onNavigate: (page: PageName) => void;
}

export default function MeuContador({ onNavigate }: MeuContadorProps) {
  const { activeClienteData, officeData } = useAuth();
  const [equipe, setEquipe] = useState<FuncionarioPortal[]>([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    if (!activeClienteData?.contadorUserId) return;

    const fetchEquipe = async () => {
      try {
        const q = query(
          collection(db, 'funcionarios'),
          where('userId', '==', activeClienteData.contadorUserId)
        );
        const snap = await getDocs(q);
        const todos = snap.docs.map(d => ({ id: d.id, ...d.data() } as FuncionarioPortal));

        // Mostrar apenas os vinculados a este cliente; se nenhum tiver vínculo, mostra todos
        const vinculados = todos.filter(f =>
          Array.isArray(f.clientesVinculados) && f.clientesVinculados.includes(activeClienteData.clienteId)
        );
        setEquipe(vinculados.length > 0 ? vinculados : todos);
      } catch (e) {
        console.error('Erro ao carregar equipe:', e);
      } finally {
        setCarregando(false);
      }
    };

    fetchEquipe();
  }, [activeClienteData]);

  const handleWhatsApp = (num?: string) => {
    if (!num) return;
    const clean = num.replace(/\D/g, '');
    const numero = clean.startsWith('55') ? clean : `55${clean}`;
    window.open(`https://wa.me/${numero}`, '_blank');
  };

  const handleEmail = (email?: string) => {
    if (!email) return;
    window.location.href = `mailto:${email}`;
  };

  const getInitials = (nome: string) =>
    nome.split(' ').map(n => n[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

  const siteUrl = officeData?.site || officeData?.website || officeData?.siteUrl;
  const telefone = officeData?.whatsapp || officeData?.telefone || officeData?.phone;
  const endereco = officeData?.endereco || [officeData?.logradouro, officeData?.numero, officeData?.bairro].filter(Boolean).join(', ');
  const estado = officeData?.estado || officeData?.uf;
  const cep = formatCep(officeData?.cep);
  const enderecoParts = [endereco, officeData?.cidade, estado, cep].filter(Boolean);

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-24">

      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 h-20 shadow-sm">
        <div className="max-w-[1600px] mx-auto px-6 h-full flex items-center justify-between">
          <div className="flex items-center gap-4">
            {officeData?.logoUrl ? (
              <img src={officeData.logoUrl} alt="Logo" className="h-12 w-auto object-contain" />
            ) : (
              <div className="w-12 h-12 bg-blue-600 rounded-lg flex items-center justify-center text-white shadow-lg shadow-blue-100">
                <Building2 size={24} />
              </div>
            )}
            <div>
              <h1 className="text-sm font-bold text-slate-900 leading-none">
                {officeData?.companyName || 'Escritório Contábil'}
              </h1>
              <p className="text-[10px] font-semibold text-blue-600 mt-1.5">
                Portal do Cliente
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate('dashboard')}
              className="flex items-center gap-2 px-4 py-2 text-slate-500 hover:text-blue-600 border border-slate-200 hover:border-blue-200 rounded-lg transition-all text-xs font-bold"
            >
              <ArrowLeft size={14} /> Voltar
            </button>
            <div className="h-8 w-px bg-slate-200" />
            <div className="hidden sm:block text-right">
              <p className="text-xs font-bold text-slate-900 leading-none truncate max-w-[220px]">
                {activeClienteData?.nomeEmpresa || 'Minha Empresa'}
              </p>
              <p className="text-[10px] font-semibold text-slate-400 mt-1">
                {activeClienteData?.cnpj || ''}
              </p>
            </div>
            <button
              onClick={() => signOut(auth)}
              className="flex items-center gap-2 px-3 py-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-100 rounded-lg transition-all"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 pt-10 space-y-8">

        {/* Título da seção */}
        <div>
          <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Meu Contador</h2>
          <p className="text-sm text-slate-400 mt-1">Informações e equipe responsável pela sua empresa</p>
        </div>

        {/* Card do Escritório */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          {/* Banner azul */}
          <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-8 py-8 flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <div className="shrink-0">
              {officeData?.logoUrl ? (
                <img
                  src={officeData.logoUrl}
                  alt="Logo do escritório"
                  className="h-20 w-20 object-contain bg-white rounded-xl p-2 shadow-lg"
                />
              ) : (
                <div className="w-20 h-20 bg-white/20 rounded-xl flex items-center justify-center">
                  <Building2 size={36} className="text-white" />
                </div>
              )}
            </div>
            <div className="text-center sm:text-left">
              <h3 className="text-xl font-bold text-white leading-tight">
                {officeData?.companyName || officeData?.nomeEscritorio || 'Escritório Contábil'}
              </h3>
              {officeData?.cnpj && (
                <p className="text-blue-200 text-sm mt-1.5">CNPJ: {officeData.cnpj}</p>
              )}
            </div>
          </div>

          {/* Dados de contato */}
          <div className="px-8 py-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {enderecoParts.length > 0 && (
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center shrink-0">
                    <MapPin size={15} className="text-slate-500" />
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold text-slate-400 mb-0.5">Endereço</p>
                    <p className="text-sm text-slate-700 leading-snug">{enderecoParts.join(', ')}</p>
                  </div>
                </div>
              )}
              {telefone && (
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center shrink-0">
                    <Phone size={15} className="text-slate-500" />
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold text-slate-400 mb-0.5">Telefone</p>
                    <p className="text-sm text-slate-700">{telefone}</p>
                  </div>
                </div>
              )}
              {officeData?.email && (
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center shrink-0">
                    <Mail size={15} className="text-slate-500" />
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold text-slate-400 mb-0.5">E-mail</p>
                    <a href={`mailto:${officeData.email}`}
                      className="text-sm text-blue-600 hover:underline">{officeData.email}</a>
                  </div>
                </div>
              )}
              {siteUrl && (
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center shrink-0">
                    <Globe size={15} className="text-slate-500" />
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold text-slate-400 mb-0.5">Site</p>
                    <a href={siteUrl.startsWith('http') ? siteUrl : `https://${siteUrl}`}
                      target="_blank" rel="noreferrer"
                      className="text-sm text-blue-600 hover:underline">
                      {siteUrl.replace(/^https?:\/\//, '')}
                    </a>
                  </div>
                </div>
              )}
            </div>

            {telefone && (
              <div className="mt-6 pt-5 border-t border-slate-100">
                <button
                  onClick={() => handleWhatsApp(telefone)}
                  className="flex items-center gap-2 bg-green-500 hover:bg-green-600 text-white font-bold text-sm px-5 py-2.5 rounded-xl transition-colors shadow-sm shadow-green-200"
                >
                  <MessageCircle size={16} /> Falar com o Contador
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Seção: Equipe */}
        <div>
          <div className="flex items-center gap-2 mb-5">
            <Users size={18} className="text-blue-600" />
            <h3 className="text-base font-bold text-slate-800">Sua Equipe Responsável</h3>
          </div>

          {carregando ? (
            <div className="flex items-center justify-center py-14">
              <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : equipe.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <Users size={36} className="mx-auto mb-3 text-slate-200" strokeWidth={1.5} />
              <p className="text-sm font-bold text-slate-400">Nenhum responsável vinculado</p>
              <p className="text-xs text-slate-300 mt-1">Entre em contato com o escritório para mais informações.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {equipe.map(f => (
                <div key={f.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow flex gap-4">
                  {/* Avatar */}
                  <div className="shrink-0">
                    {f.fotoUrl ? (
                      <img src={f.fotoUrl} alt={f.nome}
                        className="w-16 h-16 rounded-xl object-cover border border-slate-100" />
                    ) : (
                      <div className="w-16 h-16 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 font-bold text-lg border border-blue-100">
                        {getInitials(f.nome)}
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-800 text-sm truncate">{f.nome}</p>

                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      {f.departamento && (
                        <span className="text-[10px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                          {f.departamento}
                        </span>
                      )}
                      {f.cargo && (
                        <span className="text-[10px] text-slate-400 font-medium">{f.cargo}</span>
                      )}
                    </div>

                    {/* Ação rápida */}
                    <div className="flex items-center gap-2 mt-3 flex-wrap">
                      {(f.whatsapp || f.telefone) && (
                        <button
                          onClick={() => handleWhatsApp(f.whatsapp || f.telefone)}
                          className="flex items-center gap-1.5 text-[11px] font-bold text-white bg-green-500 hover:bg-green-600 px-3 py-1.5 rounded-lg transition-colors"
                        >
                          <MessageCircle size={12} /> WhatsApp
                        </button>
                      )}
                      {f.email && (
                        <button
                          onClick={() => handleEmail(f.email)}
                          className="flex items-center gap-1.5 text-[11px] font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors border border-blue-100"
                        >
                          <Mail size={12} /> E-mail
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </main>
    </div>
  );
}
