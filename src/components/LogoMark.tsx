import logoFullGavelUrl from '../assets/images/debatably_full_gavel_transparent.png';

interface LogoMarkProps {
  size?: number;
  className?: string;
}

export function LogoMark({ size = 40, className = '' }: LogoMarkProps) {
  const hasCustomSize = /\bw-/.test(className);
  return (
    <img
      src={logoFullGavelUrl}
      alt="Debatably gavel logo"
      width={size}
      height={size}
      style={hasCustomSize ? undefined : { width: size, height: size }}
      className={`object-contain bg-transparent shrink-0 select-none ${className}`}
    />
  );
}
