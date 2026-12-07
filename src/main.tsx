import {StrictMode, Component, ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {CookieNotice} from './components/CookieNotice.tsx';
import './index.css';

import { AuthProvider } from './contexts/AuthContext';

class ErrorBoundary extends Component<{children: ReactNode}, {hasError: boolean, error: Error | null}> {
 constructor(props: {children: ReactNode}) {
 super(props);
 this.state = { hasError: false, error: null };
 }

 static getDerivedStateFromError(error: Error) {
 return { hasError: true, error };
 }

 render() {
 if (this.state.hasError) {
 return (
 <div style={{ padding: "2rem", color: "red", backgroundColor: "#fee", height: "100vh" }}>
 <h1 style={{ fontSize: "2rem", fontWeight: "bold", marginBottom: "1rem" }}>Erro Crítico na Aplicação</h1>
 <p>Por favor, envie o erro abaixo para o desenvolvedor:</p>
 <pre style={{ overflow: "auto", padding: "1rem", backgroundColor: "#fdd", marginTop: "1rem" }}>
 {this.state.error?.toString()}
 {"\n"}
 {this.state.error?.stack}
 </pre>
 </div>
 );
 }
 return this.props.children;
 }
}

createRoot(document.getElementById('root')!).render(
 <StrictMode>
 <ErrorBoundary>
 <AuthProvider>
 <App />
 <CookieNotice />
 </AuthProvider>
 </ErrorBoundary>
 </StrictMode>,
);
