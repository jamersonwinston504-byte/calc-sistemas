import toast from 'react-hot-toast';

export function formatarDocumentoCliente(doc?: string): string {
  if (!doc) return '';
  const digits = doc.replace(/\D/g, '');
  if (digits.length === 14) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
  }
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }
  return doc.trim();
}

export function copiarDocumentoCliente(doc?: string) {
  const formatted = formatarDocumentoCliente(doc);
  if (!formatted) return;
  const digits = formatted.replace(/\D/g, '');
  const label = digits.length === 11 ? 'CPF' : 'CNPJ';
  navigator.clipboard?.writeText(formatted).then(
    () => toast.success(`${label} copiado!`),
    () => toast.success(`${label}: ${formatted}`),
  );
}
