interface StatusBadgeProps {
  status: 'pendente' | 'pago' | 'atrasado';
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  const map = {
    pago:     { label: 'Pago',     cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    atrasado: { label: 'Atrasado', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
    pendente: { label: 'Pendente', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  };
  const { label, cls } = map[status];
  return (
    <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${cls}`}>
      {label}
    </span>
  );
}
