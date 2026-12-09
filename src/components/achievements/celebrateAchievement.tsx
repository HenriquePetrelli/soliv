import { toast } from 'sonner';
import AchievementToast, { type CelebratedAchievement } from './AchievementToast';

const DURATION = 5000;
/** Pausa entre um aviso e o próximo, para não parecerem um só. */
const GAP_MS = 350;

const queue: CelebratedAchievement[] = [];
const queued = new Set<string>();
let showing = false;

const showNext = () => {
  const next = queue.shift();
  if (!next) {
    showing = false;
    return;
  }
  showing = true;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    queued.delete(next.title);
    setTimeout(showNext, GAP_MS);
  };
  toast.custom((id) => <AchievementToast achievement={next} onClose={() => toast.dismiss(id)} />, {
    id: `achievement-${next.title}`,
    duration: DURATION,
    position: 'top-center',
    unstyled: true,
    onDismiss: finish,
    onAutoClose: finish,
  });
};

/**
 * Comemora uma conquista em qualquer tela. Várias de uma vez entram numa fila
 * e aparecem uma por vez, nunca empilhadas.
 */
export const celebrateAchievement = (achievement: CelebratedAchievement) => {
  if (queued.has(achievement.title)) return;
  queued.add(achievement.title);
  queue.push(achievement);
  if (!showing) showNext();
};

/** Só para testes. */
export const __resetAchievementQueue = () => {
  queue.length = 0;
  queued.clear();
  showing = false;
};
