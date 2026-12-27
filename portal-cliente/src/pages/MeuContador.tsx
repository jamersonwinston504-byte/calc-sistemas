import { useState, useEffect } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db, auth } from '../services/firebase';
import { useAuth } from '../contexts/AuthContext';
import {
  Building2, Phone, Mail, Globe, MapPin,
  ArrowLeft, Users, LogOut,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import type { PageName, FuncionarioPortal } from '../types';
import { formatCep } from '../utils/portalFormatters';
import WhatsAppIcon from '../components/WhatsAppIcon';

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
    <div className="min-h-screen bg-[var(--m3-surface)] font-sans pb-20">
      {/* Header M3 */}
      <header className="bg-white/90 backdrop-blur-md border-b border-[#eef2f6] sticky top-0 z-50 h-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => onNavigate('dashboard')}
              className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-surface-container)] hover:text-[var(--m3-on-surface)] transition-colors shrink-0"
              aria-label="Voltar"
            >
              <ArrowLeft size={18} />
            </button>
            <h1 className="text-base font-bold text-[var(--m3-on-surface)] tracking-tight truncate">
              Meu Contador
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-[var(--m3-on-surface)] leading-tight truncate max-w-[220px]">
                {activeClienteData?.nomeEmpresa || 'Minha Empresa'}
              </p>
              <p className="text-[11px] text-[#747775] tabular-nums mt-0.5">
                {activeClienteData?.cnpj || ''}
              </p>
            </div>
            <button
              onClick={() => signOut(auth)}
              title="Sair"
              className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--m3-surface-low)] text-[var(--m3-on-surface-variant)] hover:bg-[var(--m3-error-container)] hover:text-[var(--m3-error)] transition-colors"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-7 space-y-6">
        {/* Card do Escritório */}
        <section className="m3-card overflow-hidden">
          <div className="bg-[var(--m3-primary)] px-6 sm:px-8 py-7 flex flex-col sm:flex-row items-center sm:items-center gap-5">
            <div className="shrink-0">
              {officeData?.logoUrl ? (
                <img
                  src={officeData.logoUrl}
                  alt="Logo do escritório"
                  className="h-16 w-16 object-contain bg-white rounded-2xl p-2 shadow-sm"
                />
              ) : (
                <div className="w-16 h-16 bg-white/15 rounded-2xl flex items-center justify-center">
                  <Building2 size={30} className="text-white" />
                </div>
              )}
            </div>
            <div className="text-center sm:text-left min-w-0">
              <h2 className="text-xl font-bold text-white leading-tight">
                {officeData?.companyName || officeData?.nomeEscritorio || 'Escritório Contábil'}
              </h2>
              {officeData?.cnpj && (
                <p className="text-white/80 text-xs font-medium mt-1 tabular-nums">CNPJ: {officeData.cnpj}</p>
              )}
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {enderecoParts.length > 0 && (
                <div className="flex items-start gap-3 rounded-2xl bg-[var(--m3-surface)] p-3.5">
                  <div className="w-9 h-9 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] rounded-full flex items-center justify-center shrink-0">
                    <MapPin size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#747775]">Endereço</p>
                    <p className="text-xs font-semibold text-[var(--m3-on-surface)] mt-0.5 leading-snug">{enderecoParts.join(', ')}</p>
                  </div>
                </div>
              )}
              {telefone && (
                <div className="flex items-start gap-3 rounded-2xl bg-[var(--m3-surface)] p-3.5">
                  <div className="w-9 h-9 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] rounded-full flex items-center justify-center shrink-0">
                    <Phone size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#747775]">Telefone / WhatsApp</p>
                    <p className="text-xs font-semibold text-[var(--m3-on-surface)] mt-0.5 tabular-nums">{telefone}</p>
                  </div>
                </div>
              )}
              {officeData?.email && (
                <div className="flex items-start gap-3 rounded-2xl bg-[var(--m3-surface)] p-3.5">
                  <div className="w-9 h-9 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] rounded-full flex items-center justify-center shrink-0">
                    <Mail size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#747775]">E-mail</p>
                    <a href={`mailto:${officeData.email}`} className="text-xs font-semibold text-[var(--m3-primary)] hover:underline block truncate mt-0.5">
                      {officeData.email}
                    </a>
                  </div>
                </div>
              )}
              {siteUrl && (
                <div className="flex items-start gap-3 rounded-2xl bg-[var(--m3-surface)] p-3.5">
                  <div className="w-9 h-9 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] rounded-full flex items-center justify-center shrink-0">
                    <Globe size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#747775]">Site</p>
                    <a
                      href={siteUrl.startsWith('http') ? siteUrl : `https://${siteUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-[var(--m3-primary)] hover:underline block truncate mt-0.5"
                    >
                      {siteUrl.replace(/^https?:\/\//, '')}
                    </a>
                  </div>
                </div>
              )}
            </div>

            {telefone && (
              <div className="mt-5 pt-5 border-t border-[#eef2f6]">
                <button
                  onClick={() => handleWhatsApp(telefone)}
                  className="inline-flex items-center gap-2 bg-[#25D366] hover:bg-[#1EBE5D] text-white font-semibold text-xs px-5 h-10 rounded-full shadow-[0_2px_10px_rgba(37,211,102,0.28)] transition-all active:scale-95"
                >
                  <WhatsAppIcon size={15} /> Falar com o escritório no WhatsApp
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Seção: Equipe */}
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Users size={18} className="text-[var(--m3-primary)]" />
            <h3 className="text-[15px] font-semibold text-[var(--m3-on-surface)]">Equipe responsável</h3>
          </div>

          {carregando ? (
            <div className="m3-card flex items-center justify-center py-14">
              <div className="w-6 h-6 border-2 border-[var(--m3-primary)] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : equipe.length === 0 ? (
            <div className="m3-card p-12 text-center">
              <div className="w-12 h-12 rounded-full bg-[var(--m3-surface-low)] text-[#747775] flex items-center justify-center mx-auto mb-3">
                <Users size={22} />
              </div>
              <p className="text-sm font-semibold text-[var(--m3-on-surface)]">Nenhum responsável vinculado</p>
              <p className="text-xs text-[#747775] mt-1">Entre em contato com o escritório para mais informações.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {equipe.map(f => (
                <div key={f.id} className="m3-card p-5 flex gap-4 hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] transition-shadow">
                  <div className="shrink-0">
                    {f.fotoUrl ? (
                      <img src={f.fotoUrl} alt={f.nome} className="w-14 h-14 rounded-full object-cover" />
                    ) : (
                      <div className="w-14 h-14 bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)] rounded-full flex items-center justify-center font-bold text-base">
                        {getInitials(f.nome)}
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-[var(--m3-on-surface)] text-sm truncate">{f.nome}</p>

                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      {f.departamento && (
                        <span className="text-[11px] font-medium text-[var(--m3-on-primary-container)] bg-[var(--m3-primary-container)] px-2.5 py-0.5 rounded-full">
                          {f.departamento}
                        </span>
                      )}
                      {f.cargo && (
                        <span className="text-xs text-[#747775]">{f.cargo}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 mt-3.5 flex-wrap">
                      {(f.whatsapp || f.telefone) && (
                        <button
                          onClick={() => handleWhatsApp(f.whatsapp || f.telefone)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#137333] bg-[#E6F4EA] hover:bg-[#CEEAD6] px-3.5 h-8 rounded-full transition-colors"
                        >
                          <WhatsAppIcon size={13} /> WhatsApp
                        </button>
                      )}
                      {f.email && (
                        <button
                          onClick={() => handleEmail(f.email)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--m3-on-primary-container)] bg-[var(--m3-primary-container)] hover:brightness-95 px-3.5 h-8 rounded-full transition-all"
                        >
                          <Mail size={13} /> E-mail
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
