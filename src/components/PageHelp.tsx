import { useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

interface PageHelpProps {
  title: string;
  description: string;
  items?: string[];
}

export default function PageHelp({ title, description, items = [] }: PageHelpProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;

    const closeOnOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('touchstart', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('touchstart', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="relative inline-flex shrink-0"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`Entenda a área ${title}`}
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        onFocus={() => setOpen(true)}
        className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200"
      >
        <HelpCircle size={16} strokeWidth={2} />
      </button>

      {open && (
        <div
          role="tooltip"
          className="absolute left-0 top-9 z-[80] w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-4 text-left shadow-xl shadow-slate-900/10"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-slate-900">Para que serve?</p>
              <p className="mt-1 text-[11px] font-semibold text-blue-600">{title}</p>
            </div>
            <button
              type="button"
              aria-label="Fechar explicação"
              onClick={() => setOpen(false)}
              className="-mr-1 -mt-1 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:hidden"
            >
              <X size={15} />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">{description}</p>
          {items.length > 0 && (
            <ul className="mt-3 space-y-2 border-t border-slate-100 pt-3">
              {items.map(item => (
                <li key={item} className="flex gap-2 text-[11px] leading-relaxed text-slate-500">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
          <span className="absolute -top-1.5 left-3 h-3 w-3 rotate-45 border-l border-t border-slate-200 bg-white" />
        </div>
      )}
    </div>
  );
}
