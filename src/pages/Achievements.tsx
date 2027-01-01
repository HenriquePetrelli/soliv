import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Flower2, Leaf, Sparkles, Sprout, Star, TreeDeciduous, Trees, Trophy } from 'lucide-react';
import { useAchievements } from '@/hooks/useAchievements';
import AchievementMedal from '@/components/achievements/AchievementMedal';
import { ACHIEVEMENT_GROUPS, achievementTheme } from '@/components/achievements/achievementIcons';
import type { AchievementProgress } from '@/lib/achievementRules';
import { AchievementsSkeleton } from '@/components/skeletons/ProgressSkeletons';
import { Progress } from '@/components/ui/progress';
import PageHeader from '@/components/PageHeader';
import PatientBottomNav from '@/components/PatientBottomNav';
import { cn } from '@/lib/utils';

const formatDay = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });

/** Níveis pela fração desbloqueada: a jornada cresce como uma planta. */
const LEVELS = [
  { min: 0, name: 'Semente', icon: Sprout },
  { min: 0.2, name: 'Broto', icon: Leaf },
  { min: 0.4, name: 'Florescendo', icon: Flower2 },
  { min: 0.6, name: 'Árvore forte', icon: TreeDeciduous },
  { min: 0.9, name: 'Floresta', icon: Trees },
];

const levelFor = (achieved: number, total: number) => {
  const ratio = total > 0 ? achieved / total : 0;
  const index = LEVELS.reduce((found, level, i) => (ratio >= level.min ? i : found), 0);
  const next = LEVELS[index + 1];
  const toNext = next ? Math.max(1, Math.ceil(next.min * total) - achieved) : 0;
  return { ...LEVELS[index], number: index + 1, next, toNext };
};

const ProgressLine = ({ progress, color }: { progress: AchievementProgress; color: string }) => (
  <div className="w-full space-y-1">
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div
        className="h-full rounded-full transition-all"
        style={{ width: `${(progress.current / progress.target) * 100}%`, backgroundColor: color }}
      />
    </div>
    <p className="text-xs tabular-nums text-muted-foreground">
      {progress.current} de {progress.target}
      {progress.unit ? ` ${progress.unit}` : ''}
    </p>
  </div>
);

/** Minhas conquistas: nível, as mais perto de desbloquear e as medalhas por tema. */
const Achievements = () => {
  const { achievements, loading, progress, checkAchievements } = useAchievements();
  const reduce = useReducedMotion();

  // Ao abrir: confere o que já dá para desbloquear e calcula o progresso de cada uma.
  const checked = useRef(false);
  useEffect(() => {
    if (loading || checked.current || achievements.length === 0) return;
    checked.current = true;
    void checkAchievements();
  }, [loading, achievements.length, checkAchievements]);

  const achievedCount = achievements.filter((a) => a.achieved).length;
  const totalCount = achievements.length;
  const level = levelFor(achievedCount, totalCount);

  const grouped = ACHIEVEMENT_GROUPS.map((group) => ({
    ...group,
    items: achievements
      .filter((a) => group.icons.includes(a.icon))
      .sort((a, b) => Number(b.achieved) - Number(a.achieved)),
  })).filter((group) => group.items.length > 0);
  const known = new Set(ACHIEVEMENT_GROUPS.flatMap((g) => g.icons));
  const others = achievements.filter((a) => !known.has(a.icon));

  // "Quase lá": as bloqueadas com mais progresso (até 3).
  const almost = achievements
    .filter((a) => !a.achieved && progress[a.title] && progress[a.title].current > 0)
    .sort((a, b) => {
      const pa = progress[a.title];
      const pb = progress[b.title];
      return pb.current / pb.target - pa.current / pa.target;
    })
    .slice(0, 3);

  const appear = (i: number) =>
    reduce ? {} : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { delay: Math.min(i, 12) * 0.03 } };

  return (
    <div className="has-tabs">
      <div className="screen">
        <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm">
          <PageHeader title="Minhas conquistas" backTo="/statistics" />
        </div>

        <main className="w-full space-y-6 p-4 md:page-gutter">
          {loading ? (
            <AchievementsSkeleton />
          ) : totalCount === 0 ? (
            <div className="flex flex-col items-center justify-center space-y-3 py-12 text-center">
              <Trophy className="h-12 w-12 text-muted-foreground" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-foreground">Nenhuma conquista ainda</h2>
              <p className="max-w-md text-sm text-muted-foreground">
                Continue cuidando de você: as conquistas chegam com as atividades do app.
              </p>
            </div>
          ) : (
            <>
              {/* Nível */}
              <section className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <motion.span
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10"
                    animate={reduce ? undefined : { y: [0, -3, 0] }}
                    transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                    aria-hidden="true"
                  >
                    <level.icon className="h-6 w-6 text-primary" />
                  </motion.span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Nível {level.number}</p>
                    <h2 className="text-lg font-semibold leading-tight text-foreground">{level.name}</h2>
                    <p className="text-sm text-muted-foreground">
                      {achievedCount} de {totalCount} conquistas
                    </p>
                  </div>
                </div>
                <Progress value={(achievedCount / totalCount) * 100} className="h-2" aria-label="Conquistas desbloqueadas" />
                <p className="text-sm text-muted-foreground">
                  {level.next
                    ? `Mais ${level.toNext} ${level.toNext === 1 ? 'conquista' : 'conquistas'} para chegar ao nível ${level.next.name}.`
                    : 'Você chegou ao último nível. Que jornada!'}
                </p>
              </section>

              {/* Quase lá */}
              {almost.length > 0 && (
                <section className="space-y-2" aria-labelledby="almost-title">
                  <h2 id="almost-title" className="flex items-center gap-1.5 text-base font-semibold text-foreground">
                    <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                    Quase lá
                  </h2>
                  <ul className="space-y-2">
                    {almost.map((achievement, i) => {
                      const theme = achievementTheme(achievement.icon);
                      return (
                        <motion.li
                          key={achievement.id}
                          {...appear(i)}
                          className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm"
                        >
                          <AchievementMedal icon={achievement.icon} achieved={false} size="sm" />
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="break-words font-semibold text-foreground">{achievement.title}</p>
                            <p className="break-words text-xs text-muted-foreground">{achievement.description}</p>
                            <ProgressLine progress={progress[achievement.title]} color={theme.color} />
                          </div>
                        </motion.li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {/* Medalhas por tema */}
              {[...grouped, ...(others.length > 0 ? [{ title: 'Outras', icon: Star, icons: [], items: others }] : [])].map(
                (group) => (
                  <section key={group.title} className="space-y-3" aria-labelledby={`group-${group.title}`}>
                    <div className="flex items-center justify-between gap-2">
                      <h2 id={`group-${group.title}`} className="flex items-center gap-2 text-base font-semibold text-foreground">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                          <group.icon className="h-4 w-4 text-primary" aria-hidden="true" />
                        </span>
                        {group.title}
                      </h2>
                      <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
                        {group.items.filter((a) => a.achieved).length}/{group.items.length}
                      </span>
                    </div>
                    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {group.items.map((achievement, i) => {
                        const theme = achievementTheme(achievement.icon);
                        const itemProgress = progress[achievement.title];
                        return (
                          <motion.li
                            key={achievement.id}
                            {...appear(i)}
                            className={cn(
                              'flex min-w-0 flex-col items-center gap-2 rounded-2xl border p-3 text-center shadow-sm',
                              achievement.achieved ? 'border-transparent' : 'border-border bg-card',
                            )}
                            style={achievement.achieved ? { backgroundColor: theme.soft, borderColor: `${theme.color}40` } : undefined}
                          >
                            <AchievementMedal icon={achievement.icon} achieved={achievement.achieved} />
                            <p
                              className={cn(
                                'break-words text-sm font-semibold leading-snug',
                                achievement.achieved ? 'text-foreground' : 'text-foreground/80',
                              )}
                            >
                              {achievement.title}
                            </p>
                            <p className="break-words text-xs leading-snug text-muted-foreground">{achievement.description}</p>
                            <div className="mt-auto w-full pt-1">
                              {achievement.achieved ? (
                                <span
                                  className="inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
                                  style={{ backgroundColor: theme.color }}
                                >
                                  {achievement.achieved_at ? formatDay(achievement.achieved_at) : 'Desbloqueada'}
                                </span>
                              ) : itemProgress ? (
                                <ProgressLine progress={itemProgress} color={theme.color} />
                              ) : (
                                <span className="text-xs font-medium text-muted-foreground">Ainda não</span>
                              )}
                            </div>
                          </motion.li>
                        );
                      })}
                    </ul>
                  </section>
                ),
              )}
            </>
          )}
        </main>
      </div>
      <PatientBottomNav />
    </div>
  );
};

export default Achievements;
