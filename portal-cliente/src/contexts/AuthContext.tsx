import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import type { ClientePortalData } from '../types';

interface AuthContextValue {
  currentUser: User | null;
  clienteData: ClientePortalData | null;
  activeClienteData: ClientePortalData | null;
  empresasDisponiveis: ClientePortalData[];
  setActiveClienteId: (clienteId: string) => void;
  officeData: any | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextValue>({
  currentUser: null,
  clienteData: null,
  activeClienteData: null,
  empresasDisponiveis: [],
  setActiveClienteId: () => {},
  officeData: null,
  loading: true,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [clienteData, setClienteData] = useState<ClientePortalData | null>(null);
  const [activeClienteId, setActiveClienteId] = useState<string>('');
  const [officeData, setOfficeData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const empresasDisponiveis: ClientePortalData[] = clienteData
    ? (clienteData.empresas?.length
      ? clienteData.empresas.map(empresa => ({
        ...clienteData,
        clienteId: empresa.clienteId,
        contadorUserId: empresa.contadorUserId || clienteData.contadorUserId,
        nomeEmpresa: empresa.nomeEmpresa,
        cnpj: empresa.cnpj || '',
      }))
      : [clienteData])
    : [];

  const activeClienteData = empresasDisponiveis.find(e => e.clienteId === activeClienteId) || empresasDisponiveis[0] || null;

  useEffect(() => {
    let unsubSnapshot: (() => void) | null = null;
    let unsubOffice: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      
      // Limpa listeners anteriores
      if (unsubSnapshot) { unsubSnapshot(); unsubSnapshot = null; }
      if (unsubOffice) { unsubOffice(); unsubOffice = null; }

      if (user) {
        setLoading(true);
        const portalRef = doc(db, 'clientes_portal', user.uid);
        
        unsubSnapshot = onSnapshot(portalRef, (snap) => {
          if (snap.exists()) {
            const data = snap.data() as ClientePortalData;
            setClienteData(data);
            setActiveClienteId(prev => {
              const empresas = data.empresas?.length ? data.empresas : [data];
              return empresas.some((empresa: any) => empresa.clienteId === prev) ? prev : data.clienteId;
            });

            // Se ainda não temos o listener do escritório, criamos
            if (data.contadorUserId && !unsubOffice) {
              console.log('Fetching office data for:', data.contadorUserId);
              unsubOffice = onSnapshot(doc(db, 'usuarios', data.contadorUserId), (officeSnap) => {
                if (officeSnap.exists()) {
                  const userData = officeSnap.data();
                  const offData = userData.officeData || {};
                  const personalData = userData.personalData || {};
                  const validThemes = new Set(['blue', 'red', 'purple', 'green', 'pink', 'orange', 'gray']);
                  const resolvedTheme = typeof userData.appTheme === 'string' && validThemes.has(userData.appTheme)
                    ? userData.appTheme
                    : 'blue';
                  document.documentElement.dataset.appTheme = resolvedTheme;
                  try {
                    window.localStorage.setItem('calc-portal-theme', resolvedTheme);
                  } catch {
                    // Ignora falha de localStorage em navegação restrita
                  }

                  setOfficeData({
                    ...offData,
                    appTheme: resolvedTheme,
                    companyName: offData.companyName || offData.officeName || offData.nomeEscritorio || offData.razaoSocial || userData.nomeEscritorio || personalData.officeName || 'Escritório Contábil',
                    cnpj: offData.cnpj || userData.cnpj || '',
                    email: offData.email || personalData.email || userData.email || '',
                    phone: offData.phone || offData.telefone || personalData.phone || userData.telefone || '',
                    telefone: offData.telefone || offData.phone || personalData.phone || userData.telefone || '',
                    whatsapp: offData.whatsapp || offData.phone || offData.telefone || personalData.phone || userData.telefone || '',
                    endereco: offData.endereco || [offData.logradouro, offData.numero, offData.bairro].filter(Boolean).join(', '),
                    cidade: offData.cidade || '',
                    estado: offData.estado || offData.uf || '',
                    logoUrl: userData.officeLogo || offData.logo || offData.logoUrl || null
                  });
                } else {
                  console.log('Office document does not exist for uid:', data.contadorUserId);
                }
              });
            }
          } else {
            setClienteData(null);
            setOfficeData(null);
          }
          setLoading(false);
        }, (err) => {
          console.error('Erro no listener do portal:', err);
          setLoading(false);
        });
      } else {
        setClienteData(null);
        setOfficeData(null);
        setLoading(false);
      }
    });

    return () => {
      unsubAuth();
      if (unsubSnapshot) unsubSnapshot();
      if (unsubOffice) unsubOffice();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ currentUser, clienteData, activeClienteData, empresasDisponiveis, setActiveClienteId, officeData, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
