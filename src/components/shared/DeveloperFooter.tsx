import { Code2 } from 'lucide-react';

interface DeveloperFooterProps {
  subtitle?: string;
  className?: string;
}

export function DeveloperFooter({ subtitle, className = '' }: DeveloperFooterProps) {
  return (
    <footer
      className={`relative z-10 w-full border-t border-white/[0.08] bg-[#020408]/95 px-6 py-3.5 text-xs font-mono text-[#B8C4D4] ${className}`}
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
        <div className="text-[#B8C4D4]">
          {subtitle ?? 'Macro Vision Academy, Burhanpur · Chronosphere: Zero Hour'}
        </div>

        <div className="inline-flex flex-wrap items-center justify-center gap-1.5 text-[#35D9FF]">
          <Code2 className="w-3.5 h-3.5 text-[#35D9FF] shrink-0" aria-hidden="true" />
          <span className="uppercase tracking-[0.14em] text-[11px] text-[#B8C4D4]">Developed by</span>
          <span className="font-semibold text-[#F5F8FC] tracking-wide">Aviral Sultaniya</span>
          <span className="text-[#00FF9D] font-bold" aria-hidden="true">&amp;</span>
          <span className="font-semibold text-[#F5F8FC] tracking-wide">Tanay Giriya</span>
        </div>
      </div>
    </footer>
  );
}
