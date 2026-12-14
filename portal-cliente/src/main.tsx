import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';

const portal = (
    <AuthProvider>
      <App />
    </AuthProvider>
);

// O StrictMode duplica efeitos no desenvolvimento. No modo emulador isso pode
// interromper vários listeners simultâneos do Firestore SDK; produção permanece inalterada.
createRoot(document.getElementById('root')!).render(
  import.meta.env.MODE === 'emulator' ? portal : <StrictMode>{portal}</StrictMode>
);
