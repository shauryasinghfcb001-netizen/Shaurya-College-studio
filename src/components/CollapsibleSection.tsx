import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleSectionProps {
  title: string;
  defaultOpen?: boolean;
  meta?: string;
  children: ReactNode;
}

export function CollapsibleSection({
  title,
  defaultOpen = true,
  meta,
  children,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="border-b border-[#E4E4DF]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-[#F7F7F5] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#2563EB] cursor-pointer"
      >
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="text-[13px] font-semibold tracking-tight text-[#18181B] whitespace-nowrap">
            {title}
          </h2>
          {meta && (
            <span className="text-[11px] font-mono tabular-nums text-[#71717A] truncate">
              {meta}
            </span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[#71717A] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>
      {open && <div className="px-5 pb-5 pt-1 space-y-4">{children}</div>}
    </section>
  );
}
