interface StatusBadgeProps {
  status: 'pendente' | 'pago' | 'atrasado';
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  const map = {
    pago: { label: 'Pago', cls: 'bg-[var(--m3-success-container)] text-[var(--m3-success)]' },
    atrasado: { label: 'Atrasado', cls: 'bg-[var(--m3-error-container)] text-[var(--m3-error)]' },
    pendente: { label: 'Pendente', cls: 'bg-[var(--m3-warning-container)] text-[var(--m3-warning)]' },
  };
  const { label, cls } = map[status];
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-medium rounded-full ${cls}`}>
      {label}
    </span>
  );
}
