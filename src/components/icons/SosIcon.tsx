import { forwardRef } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';

/**
 * Raio do SOS (preenchimento amarelo + contorno arredondado, escuro no tema
 * claro e claro no tema escuro, via --sos-icon-*). É o ícone
 * do SOS em todo o app. Aceita as mesmas props de um ícone do lucide para
 * servir onde ele é esperado (menus, listas); as cores vêm dos tokens do tema, então
 * `color` é ignorado.
 */
const SosBolt = forwardRef<SVGSVGElement, LucideProps>(({ className, style, ...rest }, ref) => (
  <svg
    ref={ref}
    viewBox="0 0 24 24"
    className={className}
    style={{ ...style, color: undefined }}
    role="img"
    aria-hidden={rest['aria-hidden'] ?? true}
    aria-label={rest['aria-label']}
  >
    <path
      d="M13.6 2.5 5 14.2h6.2l-1.2 7.3 8.9-11.7h-6.2l0.9-7.3z"
      fill="hsl(var(--sos-icon-fill))"
      stroke="hsl(var(--sos-icon-stroke))"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  </svg>
));
SosBolt.displayName = 'SosIcon';

const SosIcon = SosBolt as unknown as LucideIcon;

export default SosIcon;
