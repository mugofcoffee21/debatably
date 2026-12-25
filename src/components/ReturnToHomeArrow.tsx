import { ArrowLeft } from 'lucide-react';

interface ReturnToHomeArrowProps {
  onClick: () => void;
  label?: string;
  className?: string;
}

/**
 * Clipped clickable arrow button that navigates directly back to the homepage.
 */
export function ReturnToHomeArrow({
  onClick,
  label = 'Return to homepage',
  className = '',
}: ReturnToHomeArrowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`return-home-arrow group inline-flex items-center gap-2 bg-[#111018] text-white hover:bg-[#2D72D2] focus-visible:bg-[#2D72D2] pl-6 pr-5 py-2.5 text-sm font-semibold tracking-tight transition-all duration-200 cursor-pointer whitespace-nowrap select-none shadow-[0_6px_16px_rgba(17,16,24,0.14)] ${className}`}
    >
      <ArrowLeft className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:-translate-x-1" />
      <span>{label}</span>
    </button>
  );
}
