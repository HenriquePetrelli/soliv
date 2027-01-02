import { ProgressSection } from './ProgressSection';
import { lazy, Suspense } from 'react';
import { Smile, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { usePatientMoodHistory } from '@/hooks/usePatientMoodHistory';
import { MoodChartSkeleton, MoodTrendSkeleton } from '@/components/skeletons/ProgressSkeletons';
import { MOOD_OPTIONS } from '@/components/moodOptions';

const MoodAreaChart = lazy(() => import('./MoodAreaChart'));

const TREND_COPY = {
  up: { Icon: TrendingUp, text: 'Seu humor melhorou neste período.', color: 'text-success' },
  down: { Icon: TrendingDown, text: 'Seu humor caiu neste período. Conversar com um psicólogo pode ajudar.', color: 'text-destructive' },
  stable: { Icon: Minus, text: 'Seu humor se manteve estável neste período.', color: 'text-muted-foreground' },
  low: { Icon: Minus, text: 'Seu humor se manteve baixo neste período. Conversar com um psicólogo pode ajudar.', color: 'text-destructive' },
} as const;

/** Estável com média abaixo disso (mais perto de "Mal" que de "Neutro") é humor baixo, não só estável. */
const LOW_MOOD_AVERAGE = 2.5;

export const MoodTrendChart = () => {
  const { entries, loading, average, trend } = usePatientMoodHistory(30);
  const feedback = trend === 'stable' && average !== null && average < LOW_MOOD_AVERAGE ? 'low' : trend;

  if (loading) return <MoodTrendSkeleton />;

  return (
    <ProgressSection icon={Smile} title="Evolução do humor" subtitle="Últimos 30 dias">
      <div>
        {entries.length === 0 ? (
          <div className="text-center py-6 space-y-2">
            <Smile className="w-8 h-8 mx-auto text-muted-foreground/50" />
            <p className="text-sm font-medium text-foreground">Nenhum registro de humor nos últimos 30 dias</p>
            <p className="text-xs text-muted-foreground max-w-xs mx-auto">
              Registre como você se sente na tela inicial para acompanhar sua evolução ao longo do tempo.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* O gráfico (biblioteca de ~550 KB) carrega à parte: o resto da tela aparece antes. */}
            <Suspense fallback={<MoodChartSkeleton />}>
              <MoodAreaChart entries={entries} />
            </Suspense>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {MOOD_OPTIONS.slice().reverse().map((m) => (
                <span key={m.value} className="flex items-center gap-1">
                  <m.Icon className={`w-3.5 h-3.5 ${m.colorClass}`} />
                  {m.label}
                </span>
              ))}
            </div>

            {(average !== null || feedback) && (
              <div className="flex flex-col gap-1.5 text-sm pt-2 border-t sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                {average !== null && (
                  <span className="shrink-0 text-muted-foreground">
                    Humor médio: <span className="font-semibold text-foreground">{average.toFixed(1).replace('.', ',')} de 5</span>
                  </span>
                )}
                {feedback && (
                  <span className={`flex items-start gap-1.5 font-medium ${TREND_COPY[feedback].color}`}>
                    {(() => {
                      const { Icon } = TREND_COPY[feedback];
                      return <Icon className="mt-0.5 h-4 w-4 shrink-0" />;
                    })()}
                    {TREND_COPY[feedback].text}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </ProgressSection>
  );
};

export default MoodTrendChart;
