import { motion, useReducedMotion } from 'framer-motion';
import { Sparkles, X } from 'lucide-react';
import { achievementIcon, achievementTheme } from './achievementIcons';

export interface CelebratedAchievement {
  title: string;
  description: string;
  icon: string;
}

const SPARKS = 10;
/** Igual à duração do toast (celebrateAchievement): a barra mostra quanto falta. */
const DURATION_S = 5;

/**
 * Aviso de conquista: cartão limpo com a medalha brilhando à esquerda, o nome
 * da conquista em destaque e uma barra fina que mostra quanto tempo falta.
 */
const AchievementToast = ({ achievement, onClose }: { achievement: CelebratedAchievement; onClose: () => void }) => {
  const reduce = useReducedMotion();
  const theme = achievementTheme(achievement.icon);
  const Icon = achievementIcon(achievement.icon);

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={reduce ? false : { opacity: 0, y: -16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
      className="relative w-[min(92vw,380px)] overflow-hidden rounded-[22px] border border-border/60 bg-card shadow-[0_12px_40px_-12px_rgba(15,23,42,0.35)]"
    >
      {/* Brilho suave da cor da conquista atrás da medalha */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full blur-2xl"
        style={{ backgroundColor: theme.color, opacity: 0.18 }}
      />

      <div className="relative flex items-center gap-4 px-4 py-4 pr-10">
        <div className="relative shrink-0">
          {!reduce &&
            Array.from({ length: SPARKS }, (_, i) => {
              const angle = (i / SPARKS) * Math.PI * 2;
              return (
                <motion.span
                  key={i}
                  aria-hidden="true"
                  className="absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: theme.color, marginLeft: -3, marginTop: -3 }}
                  initial={{ x: 0, y: 0, opacity: 0, scale: 0.5 }}
                  animate={{ x: Math.cos(angle) * 38, y: Math.sin(angle) * 38, opacity: [0, 1, 0], scale: 1 }}
                  transition={{ duration: 0.9, delay: 0.15, ease: 'easeOut' }}
                />
              );
            })}
          <motion.div
            initial={reduce ? false : { scale: 0.4, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 16 }}
            className="relative flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{
              background: `linear-gradient(145deg, ${theme.color}, ${theme.color}CC)`,
              boxShadow: `0 8px 20px -6px ${theme.color}99, inset 0 1px 0 rgba(255,255,255,0.35)`,
            }}
          >
            <Icon className="h-7 w-7 text-white drop-shadow-sm" aria-hidden="true" />
          </motion.div>
        </div>

        <motion.div
          className="min-w-0 flex-1"
          initial={reduce ? false : { opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.12, duration: 0.3 }}
        >
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
            style={{ color: theme.color, backgroundColor: theme.soft.replace(/0\.08\)$/, '0.12)') }}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Nova conquista
          </span>
          <p className="mt-1.5 break-words text-[15px] font-bold leading-tight text-foreground">{achievement.title}</p>
          <p className="mt-0.5 break-words text-[13px] leading-snug text-muted-foreground">{achievement.description}</p>
        </motion.div>
      </div>

      <button
        type="button"
        onClick={onClose}
        className="absolute right-2.5 top-2.5 rounded-full p-1.5 text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
        aria-label="Fechar"
      >
        <X className="h-4 w-4" />
      </button>

      {/* Tempo restante */}
      {!reduce && (
      <div className="h-1 w-full bg-muted/60">
        <motion.div
          className="h-full origin-left"
          style={{ backgroundColor: theme.color }}
          initial={{ scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: DURATION_S, ease: 'linear' }}
        />
      </div>
      )}
    </motion.div>
  );
};

export default AchievementToast;
