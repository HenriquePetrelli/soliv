import type { ReactNode } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Skeletons de Meu Progresso, Histórico completo e Minhas conquistas. Cada
 * peça tem as medidas da peça real (ProgressTile, ProgressSection, GoalCard,
 * FeedList) e serve tanto para a página inteira quanto para a seção que ainda
 * busca os dados: ao mudar o visual de uma, mudar aqui também.
 */

/** Uma linha de texto: ocupa a altura da linha real e mostra a barra no meio. */
const TextLine = ({ line, bar, width }: { line: string; bar: string; width: string }) => (
  <div className={`flex items-center ${line}`}>
    <Skeleton className={`max-w-full ${bar} ${width}`} />
  </div>
);

/** Ícone em caixa + título + subtítulo, igual no atalho, na seção e na lista. */
const IconAndText = ({ title = "w-36", subtitle = "w-48", extra }: { title?: string; subtitle?: string; extra?: string }) => (
  <>
    <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
    <div className="min-w-0 flex-1">
      <TextLine line="h-5" bar="h-4" width={title} />
      <TextLine line="h-5" bar="h-3" width={subtitle} />
      {extra && <TextLine line="h-4" bar="h-3" width={extra} />}
    </div>
  </>
);

/** Dias seguidos (StreakCard): número grande, texto e ícone. */
export const StreakCardSkeleton = () => (
  <div className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
    <Skeleton className="h-12 w-12 shrink-0 rounded-lg" />
    <div className="min-w-0 flex-1">
      <TextLine line="h-5" bar="h-4" width="w-28" />
      <TextLine line="h-5" bar="h-3" width="w-40" />
    </div>
    <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
  </div>
);

/** Atalho do topo (ProgressTile). */
export const ProgressTileSkeleton = ({ title, subtitle }: { title?: string; subtitle?: string }) => (
  <div className="flex h-full w-full items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
    <IconAndText title={title} subtitle={subtitle} />
    <Skeleton className="h-4 w-4 shrink-0 rounded" />
  </div>
);

/** Seção de Meu Progresso (ProgressSection) com o cabeçalho ainda em cinza. */
export const ProgressSectionSkeleton = ({ children, title, subtitle }: { children: ReactNode; title?: string; subtitle?: string }) => (
  <Card className="overflow-hidden" aria-busy="true">
    <CardHeader className="pb-3">
      <div className="flex min-h-11 items-center gap-3">
        <IconAndText title={title} subtitle={subtitle} />
      </div>
    </CardHeader>
    <CardContent className="pt-0">{children}</CardContent>
  </Card>
);

/** Área do gráfico: barras de alturas diferentes sobre a linha de base. */
export const MoodChartSkeleton = () => (
  <div className="flex h-[180px] items-end gap-2 border-b border-border pl-6" aria-hidden="true">
    {["h-[35%]", "h-[55%]", "h-[45%]", "h-[70%]", "h-[60%]", "h-[80%]", "h-[65%]", "h-[90%]"].map((height) => (
      <Skeleton key={height} className={`flex-1 rounded-b-none ${height}`} />
    ))}
  </div>
);

export const MoodTrendSkeleton = () => (
  <ProgressSectionSkeleton title="w-40" subtitle="w-28">
    <div className="space-y-3">
      <MoodChartSkeleton />
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {["w-16", "w-12", "w-16", "w-12", "w-20"].map((width, i) => (
          <TextLine key={i} line="h-4" bar="h-3" width={width} />
        ))}
      </div>
      <div className="flex items-center justify-between border-t pt-2">
        <TextLine line="h-5" bar="h-3.5" width="w-24" />
        <TextLine line="h-5" bar="h-3.5" width="w-32" />
      </div>
    </div>
  </ProgressSectionSkeleton>
);

export const InsightsSkeleton = () => (
  <ProgressSectionSkeleton title="w-28" subtitle="w-60">
    <div>
      <TextLine line="h-5" bar="h-3" width="w-full" />
      <TextLine line="h-5" bar="h-3" width="w-11/12" />
      <TextLine line="h-5" bar="h-3" width="w-1/2" />
    </div>
  </ProgressSectionSkeleton>
);

const GoalCardSkeleton = () => (
  <Card className="border-2">
    <CardHeader className="pb-3">
      <div className="flex items-start gap-3">
        <Skeleton className="h-[50px] w-[50px] shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <TextLine line="h-5" bar="h-4" width="w-3/4" />
          <Skeleton className="my-1.5 h-5 w-20 rounded-full" />
          <TextLine line="h-5" bar="h-3" width="w-full" />
          <TextLine line="h-5" bar="h-3" width="w-2/3" />
        </div>
      </div>
    </CardHeader>
    <CardContent className="space-y-2">
      <div className="flex items-center justify-between">
        <TextLine line="h-5" bar="h-3" width="w-20" />
        <TextLine line="h-5" bar="h-3" width="w-10" />
      </div>
      <Skeleton className="h-3 w-full rounded-full" />
      <div className="flex justify-end">
        <TextLine line="h-7" bar="h-4" width="w-10" />
      </div>
    </CardContent>
  </Card>
);

export const WeeklyGoalsSkeleton = () => (
  <ProgressSectionSkeleton title="w-36" subtitle="w-32">
    <div className="space-y-5">
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <TextLine line="h-5" bar="h-3.5" width="w-36" />
          <TextLine line="h-5" bar="h-3.5" width="w-8" />
        </div>
        <Skeleton className="h-2 w-full rounded-full" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <GoalCardSkeleton />
        <GoalCardSkeleton />
      </div>
      <Skeleton className="h-9 w-full rounded-lg" />
    </div>
  </ProgressSectionSkeleton>
);

export const OverviewSkeleton = () => (
  <ProgressSectionSkeleton title="w-24" subtitle="w-44">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="min-w-0 rounded-xl border border-border bg-card p-3">
          <Skeleton className="mb-2 h-9 w-9 rounded-lg" />
          <Skeleton className="h-5 w-10" />
          <div className="mt-1.5">
            <TextLine line="h-4" bar="h-3" width="w-4/5" />
          </div>
        </div>
      ))}
    </div>
  </ProgressSectionSkeleton>
);

/** Lista de atividades (FeedList). `withTime`: hora e dia à direita, como no histórico. */
export const FeedListSkeleton = ({ count = 5, withTime = false }: { count?: number; withTime?: boolean }) => (
  <ul className="divide-y divide-border" aria-hidden="true">
    {Array.from({ length: count }).map((_, i) => (
      <li key={i} className="flex items-center gap-3 py-3">
        <IconAndText title={i % 2 ? "w-32" : "w-44"} subtitle="w-20" extra={withTime ? undefined : "w-24"} />
        {withTime && (
          <div className="flex shrink-0 flex-col items-end">
            <TextLine line="h-4" bar="h-3" width="w-10" />
            <TextLine line="h-4" bar="h-3" width="w-12" />
          </div>
        )}
      </li>
    ))}
  </ul>
);

export const RecentActivitiesSkeleton = () => (
  <ProgressSectionSkeleton title="w-40" subtitle="w-44">
    <FeedListSkeleton />
  </ProgressSectionSkeleton>
);

/** Meu Progresso inteiro, na ordem da tela. */
export const StatisticsSkeleton = () => (
  <div className="space-y-6" aria-busy="true" aria-label="Carregando">
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <StreakCardSkeleton />
      </div>
      <ProgressTileSkeleton title="w-36" subtitle="w-40" />
      <ProgressTileSkeleton title="w-44" subtitle="w-52" />
      <ProgressTileSkeleton title="w-44" subtitle="w-52" />
      <ProgressTileSkeleton title="w-36" subtitle="w-60" />
    </div>
    <MoodTrendSkeleton />
    <InsightsSkeleton />
    <WeeklyGoalsSkeleton />
    <OverviewSkeleton />
    <RecentActivitiesSkeleton />
  </div>
);

/** Histórico completo: filtros (mês e tipo) e a lista do mês. */
export const ActivityHistorySkeleton = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Carregando">
    <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <Skeleton className="h-11 w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-10 rounded-full" />
        ))}
      </div>
    </div>
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex min-h-11 items-center gap-3">
        <IconAndText title="w-40" subtitle="w-20" />
      </div>
      <FeedListSkeleton count={6} withTime />
      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-4">
        <Skeleton className="h-11 rounded-lg" />
        <Skeleton className="h-11 rounded-lg" />
      </div>
    </div>
  </div>
);

/** Minhas conquistas: nível no topo e as medalhas em grade. */
export const AchievementsSkeleton = () => (
  <div className="space-y-6" aria-busy="true" aria-label="Carregando">
    <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <Skeleton className="h-12 w-12 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <TextLine line="h-4" bar="h-3" width="w-14" />
          <TextLine line="h-6" bar="h-4" width="w-28" />
          <TextLine line="h-5" bar="h-3" width="w-32" />
        </div>
      </div>
      <Skeleton className="h-2 w-full rounded-full" />
      <TextLine line="h-5" bar="h-3" width="w-3/4" />
    </div>
    {[6, 3].map((count) => (
      <div key={count} className="space-y-2">
        <div className="flex items-center justify-between">
          <TextLine line="h-6" bar="h-4" width="w-36" />
          <TextLine line="h-6" bar="h-3" width="w-8" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="flex min-w-0 flex-col items-center gap-2 rounded-2xl border border-border bg-card p-3 shadow-sm">
              <Skeleton className="h-16 w-16 rounded-full" />
              <TextLine line="h-5 w-full justify-center" bar="h-3.5" width="w-2/3" />
              <div className="w-full">
                <TextLine line="h-4 justify-center" bar="h-3" width="w-5/6" />
                <TextLine line="h-4 justify-center sm:hidden" bar="h-3" width="w-1/2" />
              </div>
              <TextLine line="h-5 w-full justify-center" bar="h-3" width="w-1/2" />
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
);
