import type { ReactNode } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import PageHeader from "@/components/PageHeader";
import { homeLayoutHint } from "@/lib/homeLayoutHint";
import { SkeletonList, SkeletonSectionCard, SkeletonStatsGrid } from "@/components/skeletons/Skeletons";

/**
 * Skeletons de página: cada um repete a estrutura da tela que vai aparecer
 * (cabeçalho, cartões, listas), para nada pular de lugar quando os dados
 * chegam. O mesmo skeleton aparece enquanto o código da página baixa
 * (RouteSkeleton) e enquanto ela busca os dados.
 */

/** Tela com o cabeçalho colorido (PageHeader) e o conteúdo centralizado. */
export const ScreenSkeleton = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <div className="has-tabs" aria-busy="true" aria-label="Carregando">
    <div className="screen">
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm">
        {title ? (
          <PageHeader title={title} />
        ) : (
          <div className="bg-brand">
            <div className="md:page-gutter px-4 sm:px-6 h-14 flex items-center gap-2">
              <div className="w-12" />
              <div className="flex-1 flex justify-center">
                <Skeleton className="h-4 w-36 bg-white/25" />
              </div>
              <div className="w-12" />
            </div>
          </div>
        )}
      </div>
      <main className="w-full p-4 space-y-5 md:page-gutter">{children}</main>
    </div>
  </div>
);

/** Linhas de texto curtas, como o parágrafo de introdução das telas. */
export const IntroLinesSkeleton = ({ lines = 2 }: { lines?: number }) => (
  <div className="space-y-2">
    {Array.from({ length: lines }).map((_, i) => (
      <Skeleton key={i} className={`h-3 ${i === lines - 1 ? "w-2/3" : "w-full"}`} />
    ))}
  </div>
);

/** Cartão com ícone em caixa + título + subtítulo (+ botão opcional). */
export const IconCardSkeleton = ({ withButton = false }: { withButton?: boolean }) => (
  <Card className="border-border/60">
    <CardContent className="p-4 space-y-4">
      <div className="flex items-start gap-3">
        <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      </div>
      {withButton && <Skeleton className="h-10 w-full rounded-lg" />}
    </CardContent>
  </Card>
);

/** Lista de cartões com ícone, como notificações, conquistas e planos. */
export const CardListSkeleton = ({ count = 3 }: { count?: number }) => (
  <div className="space-y-3">
    {Array.from({ length: count }).map((_, i) => (
      <IconCardSkeleton key={i} />
    ))}
  </div>
);

/** Formulário: rótulos + campos + botão. */
export const FormCardSkeleton = ({ fields = 2, title = true }: { fields?: number; title?: boolean }) => (
  <Card className="border-border/60">
    <CardContent className="p-5 space-y-4">
      {title && <Skeleton className="h-5 w-44" />}
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      ))}
      <Skeleton className="h-10 w-full rounded-lg" />
    </CardContent>
  </Card>
);

/* ------------------------------------------------------------------ */
/* Paciente                                                            */
/* ------------------------------------------------------------------ */

/** Saldo no topo da Home: um cartão por item (ou o convite do plano grátis). */
export const HomeAllowanceSkeleton = () => {
  const items = homeLayoutHint.allowanceItems;
  if (items === 0) return <Skeleton className="h-[126px] w-full rounded-2xl sm:h-[78px]" />;
  if (homeLayoutHint.allowanceShared) {
    return (
      <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-2.5 shadow-sm min-[375px]:p-3 sm:px-3.5" aria-hidden="true">
        <div className="flex min-h-10 items-center gap-2 sm:min-h-11 sm:gap-3">
          <Skeleton className="h-9 w-9 rounded-xl sm:h-11 sm:w-11" />
          <Skeleton className="h-5 w-24" />
          <Skeleton className="ml-auto h-8 w-28 rounded-[8px]" />
        </div>
        <Skeleton className="h-[50px] w-full rounded-xl sm:h-[58px]" />
      </div>
    );
  }
  return (
    <div className="grid gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${items}, minmax(0, 1fr))` }} aria-hidden="true">
      {Array.from({ length: items }).map((_, i) => (
        <div
          key={i}
          className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border bg-card p-2.5 shadow-sm min-[375px]:p-3 sm:px-3.5"
        >
          <div className="flex min-h-9 items-center gap-2 sm:min-h-7 sm:gap-2.5">
            <Skeleton className="h-5 w-5 rounded-md" />
            <Skeleton className="h-6 w-20" />
          </div>
          <div className="flex gap-1.5">
            <Skeleton className="h-8 w-14 rounded-[8px]" />
            <Skeleton className="h-8 w-16 rounded-[8px]" />
          </div>
        </div>
      ))}
    </div>
  );
};

/** Home: saldo, humor, "Meus hábitos" (se a pessoa tem) e "Seus recursos". */
export const HomeSkeleton = () => {
  const { hasHabits, moodEnabled } = homeLayoutHint;
  return (
    <div className="flex w-full flex-col gap-3" aria-busy="true" aria-label="Carregando">
      <HomeAllowanceSkeleton />
      <div className={`grid grid-cols-1 gap-x-6 gap-y-3 ${hasHabits ? "xl:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
        {moodEnabled && (
          <div className="min-w-0 self-start rounded-2xl border border-border bg-card px-4 py-2.5 shadow-sm">
            <div className="flex min-h-8 items-center justify-between gap-3">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-4 w-12" />
            </div>
            <Skeleton className="mb-1 mt-2 h-16 w-full rounded-xl lg:h-[46px] xl:h-16" />
          </div>
        )}
        {hasHabits && (
          <div
            className={`min-w-0 self-start space-y-4 rounded-2xl border border-border bg-card px-4 py-4 shadow-sm xl:col-start-2 xl:row-start-1 ${
              moodEnabled ? "xl:row-span-2" : ""
            }`}
          >
            <Skeleton className="h-5 w-32" />
            {[0, 1].map((i) => (
              <div key={i} className="hidden items-center gap-3 lg:flex lg:py-2">
                <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-2 w-full rounded-full" />
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="mt-2 min-w-0 self-start lg:mt-3 xl:col-start-1">
          <div className="mb-3 flex h-6 items-center lg:h-7">
            <Skeleton className="h-5 w-36" />
          </div>
          <div className="grid grid-cols-1 gap-2.5 lg:gap-3.5">
            {[0, 1].map((group) => (
              <div key={group} className="rounded-[20px] border border-border bg-card p-2.5 shadow-xs min-[360px]:p-3 lg:p-3.5">
                <div className="mb-2 flex h-5 items-center lg:mb-2.5">
                  <Skeleton className="h-3.5 w-24" />
                </div>
                <div className="grid grid-cols-3 gap-2 lg:gap-2.5">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card px-1 pb-2 pt-3 lg:pt-3.5">
                      <Skeleton className="h-[42px] w-[42px] rounded-[14px] lg:h-[46px] lg:w-[46px]" />
                      <div className="grid h-[34px] w-full place-items-center">
                        <Skeleton className="h-3 w-2/3" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/** Cartão de abertura com ícone, título, texto e campo de busca (Respiração, Sons). */
const SearchHeroSkeleton = () => (
  <Card className="border-border/60">
    <CardContent className="p-4 space-y-4">
      <div className="flex items-start gap-3">
        <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      </div>
      <Skeleton className="h-10 w-full rounded-lg" />
    </CardContent>
  </Card>
);

/** Título de seção com subtítulo (ex.: "Técnicas de respiração"). */
const SectionTitleSkeleton = ({ trailing = false }: { trailing?: boolean }) => (
  <div className="flex items-end justify-between gap-4">
    <div className="space-y-1.5">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-3 w-48" />
    </div>
    {trailing && <Skeleton className="h-3 w-16" />}
  </div>
);

/** Respiração guiada: abertura com busca, filtros e cartões de técnica. */
export const BreathingBodySkeleton = () => (
  <>
    <SearchHeroSkeleton />
    <div className="flex flex-wrap gap-2">
      {[14, 16, 20, 24].map((w, i) => (
        <Skeleton key={i} className="h-8 rounded-full" style={{ width: `${w * 4}px` }} />
      ))}
    </div>
    <SectionTitleSkeleton trailing />
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <Card key={i} className="border-border/60">
          <CardContent className="flex items-start gap-3 p-4">
            <Skeleton className="h-11 w-11 rounded-xl shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-4 w-28 rounded-full" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  </>
);

/** Sons terapêuticos: abertura com busca e cartões grandes de categoria. */
export const SoundsBodySkeleton = () => (
  <>
    <SearchHeroSkeleton />
    <SectionTitleSkeleton />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i} className="border-border/60">
          <CardContent className="space-y-3 p-5">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-48" />
            <Skeleton className="h-3 w-12" />
          </CardContent>
        </Card>
      ))}
    </div>
  </>
);

/** Comer com atenção: um cartão centralizado com ícone, texto e botão. */
export const MindfulEatingBodySkeleton = () => (
  <Card className="border-border/60">
    <CardContent className="flex flex-col items-center gap-3 p-6">
      <Skeleton className="h-8 w-8 rounded-full" />
      <Skeleton className="h-5 w-48" />
      <div className="w-full space-y-2">
        <Skeleton className="mx-auto h-3 w-full" />
        <Skeleton className="mx-auto h-3 w-5/6" />
        <Skeleton className="mx-auto h-3 w-2/3" />
      </div>
      <Skeleton className="h-10 w-full rounded-lg" />
    </CardContent>
  </Card>
);

/** Adicionar hábito: grupos com título e cartões de tipo de hábito. */
export const HabitCatalogSkeleton = () => (
  <>
    {[4, 2].map((rows, g) => (
      <section key={g} className="space-y-2">
        <Skeleton className="h-3 w-24" />
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
            <Skeleton className="h-11 w-11 rounded-xl shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-full" />
            </div>
            <Skeleton className="h-4 w-4 rounded shrink-0" />
          </div>
        ))}
      </section>
    ))}
  </>
);

/** Formulário de um hábito: cartão do tipo, campos, lembretes e botão. */
export const HabitFormSkeleton = () => (
  <>
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
      <Skeleton className="h-11 w-11 rounded-xl shrink-0" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3 w-full" />
      </div>
    </div>
    {Array.from({ length: 3 }).map((_, i) => (
      <div key={i} className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
    ))}
    <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-6 w-11 rounded-full" />
      </div>
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-10 w-full rounded-lg" />
    </div>
    <Skeleton className="h-11 w-full rounded-lg" />
  </>
);

/** Detalhe de um hábito: anel do dia com registros rápidos, histórico e lembrete. */
export const HabitDetailSkeleton = () => (
  <>
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-card p-5">
      <Skeleton className="h-36 w-36 rounded-full" />
      <Skeleton className="h-4 w-40" />
      <div className="grid w-full grid-cols-2 gap-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-11 rounded-full" />
        ))}
      </div>
    </div>
    <div className="grid grid-cols-3 gap-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="space-y-2 rounded-2xl border border-border bg-card p-3">
          <Skeleton className="h-3 w-4/5" />
          <Skeleton className="h-5 w-10" />
          <Skeleton className="h-3 w-full" />
        </div>
      ))}
    </div>
    <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <Skeleton className="h-4 w-32" />
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex flex-col items-center gap-2">
            <Skeleton className="h-28 w-full rounded-lg" />
            <Skeleton className="h-3 w-6" />
          </div>
        ))}
      </div>
      <Skeleton className="h-3 w-1/2" />
    </div>
    <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  </>
);

/** Meus hábitos: cartão do dia (anel + botões) e cartão do que está largando. */
export const HabitsListSkeleton = () => (
  <div className="space-y-6" aria-busy="true" aria-label="Carregando">
    <div className="space-y-3">
      <Skeleton className="h-5 w-16" />
      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
        <div className="flex items-center gap-4">
          <Skeleton className="h-[68px] w-[68px] shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-9 flex-1 rounded-full" />
          ))}
        </div>
      </div>
    </div>
    <div className="space-y-3">
      <Skeleton className="h-5 w-24" />
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="h-4 w-4 rounded" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-14 rounded-lg" />
          <Skeleton className="h-14 rounded-lg" />
        </div>
        <Skeleton className="h-3 w-full" />
      </div>
    </div>
  </div>
);

/** Portal da empresa: empresa e vagas, convite, uso do mês e desligamento. */
export const CompanyPortalBodySkeleton = () => (
  <>
    {[3, 3, 3, 2].map((lines, i) => (
      <div key={i} className="space-y-3 rounded-2xl border border-border bg-card p-5">
        <Skeleton className="h-5 w-40" />
        {Array.from({ length: lines }).map((_, j) => (
          <Skeleton key={j} className={j === lines - 1 ? "h-10 w-full rounded-lg" : "h-3 w-3/4"} />
        ))}
      </div>
    ))}
  </>
);

/** Editor do plano de segurança: texto de abertura, partes do plano e CVV. */
export const SafetyPlanEditorSkeleton = () => (
  <>
    <div className="space-y-2">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-2/3" />
    </div>
    <SafetyPlanPartsSkeleton />
  </>
);

/** Edição do plano: título e as partes (número, nome e seta), recolhidas. */
export const SafetyPlanPartsSkeleton = () => (
  <div className="space-y-5" aria-busy="true" aria-label="Carregando">
    <div className="space-y-2">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-11 w-full rounded-lg" />
      <Skeleton className="h-3 w-2/3" />
    </div>
    <div className="space-y-3">
      {["w-32", "w-44", "w-52", "w-36", "w-40", "w-48"].map((width, i) => (
        <div key={i} className="flex h-[58px] items-center gap-3 rounded-2xl border border-border/70 bg-card/80 px-3 shadow-sm sm:px-4">
          <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
          <Skeleton className={`h-4 ${width}`} />
          <Skeleton className="ml-auto h-4 w-4 rounded" />
        </div>
      ))}
    </div>
  </div>
);

/** Planos de segurança: cada plano com nome, lápis e lixeira. */
export const SafetyPlanListSkeleton = () => (
  <div className="space-y-2" aria-busy="true" aria-label="Carregando">
    {Array.from({ length: 3 }).map((_, i) => (
      <div key={i} className="flex h-[54px] items-center gap-2 rounded-xl border bg-card px-4">
        <Skeleton className="h-5 w-5 shrink-0 rounded" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="ml-auto h-4 w-4 rounded" />
        <Skeleton className="ml-5 h-4 w-4 rounded" />
      </div>
    ))}
  </div>
);

/** Plano de segurança aberto para leitura. */
export const SafetyPlanViewSkeleton = () => (
  <div className="space-y-5" aria-busy="true" aria-label="Carregando">
    <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <Skeleton className="h-3 w-44" />
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-5 w-1/2" />
    </div>
    {Array.from({ length: 3 }).map((_, i) => (
      <div key={i} className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center gap-3">
          <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
          <Skeleton className="h-4 w-40" />
        </div>
        <div className="mt-3 space-y-3 pl-10">
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-2/3" />
        </div>
      </div>
    ))}
  </div>
);

/** Grupo de apoio: botão de sintomas, filtro e depoimentos. */
export const SupportGroupDetailSkeleton = () => (
  <>
    <Skeleton className="mx-auto h-8 w-32 rounded-lg" />
    <Skeleton className="h-10 w-full rounded-lg" />
    <div className="space-y-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i} className="border-border/60">
          <CardContent className="space-y-3 p-5">
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </CardContent>
        </Card>
      ))}
    </div>
  </>
);

/** Volta do checkout: cartão centralizado com ícone, título, lista e botão. */
export const SubscriptionResultSkeleton = () => (
  <div className="flex min-h-screen items-center justify-center bg-background p-4" aria-busy="true" aria-label="Carregando">
    <Card className="w-full max-w-md border-border/60">
      <CardContent className="flex flex-col items-center gap-3 p-6">
        <Skeleton className="h-12 w-12 rounded-full" />
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-3 w-56" />
        <div className="w-full space-y-2 rounded-lg bg-muted/40 p-4">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-5/6" />
          <Skeleton className="h-3 w-4/6" />
        </div>
        <Skeleton className="h-10 w-full rounded-lg" />
      </CardContent>
    </Card>
  </div>
);

/** Categoria ou playlist de sons: descrição, total com "Reproduzir todos" e a lista. */
export const SoundListSkeleton = ({ withDescription = true }: { withDescription?: boolean }) => (
  <>
    {withDescription && <IntroLinesSkeleton lines={2} />}
    <div className="flex items-center justify-between">
      <div className="space-y-1.5">
        <Skeleton className="h-5 w-8" />
        <Skeleton className="h-3 w-24" />
      </div>
      <Skeleton className="h-9 w-40 rounded-full" />
    </div>
    <div className="space-y-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <Card key={i} className="border-border/60">
          <CardContent className="flex items-center gap-3 p-3">
            <Skeleton className="h-10 w-10 rounded-lg shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-40" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  </>
);

/** Player de som: visual redondo, nome, barra de tempo, play e ambientes. */
export const SoundPlayerSkeleton = () => (
  <div className="flex flex-col items-center gap-4">
    <Skeleton className="aspect-square w-full max-w-[280px] rounded-full" />
    <Skeleton className="h-5 w-32" />
    <Skeleton className="h-3 w-24" />
    <Skeleton className="h-2 w-full rounded-full" />
    <Skeleton className="h-12 w-12 rounded-full" />
    <div className="grid w-full grid-cols-2 gap-2">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-8 rounded-lg" />
      ))}
    </div>
    <Skeleton className="h-9 w-full rounded-lg" />
  </div>
);

/** Fim de um som: cartão centralizado com ícone, pergunta e dois botões. */
export const SoundFeedbackSkeleton = () => (
  <div className="flex min-h-screen items-center justify-center bg-background p-6 pb-24" aria-busy="true" aria-label="Carregando">
    <Card className="w-full max-w-md border-border/60">
      <CardContent className="flex flex-col items-center gap-3 p-6">
        <Skeleton className="h-14 w-14 rounded-full" />
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3 w-48" />
        <Skeleton className="mt-2 h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </CardContent>
    </Card>
  </div>
);

/** Meu Diário: cartão de filtros por humor e as anotações. */
export const JournalBodySkeleton = () => (
  <>
    <Card className="border-border/60">
      <CardContent className="space-y-3 p-3">
        <Skeleton className="h-9 w-full rounded-lg" />
        <div className="flex gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-10 rounded-lg" />
          ))}
        </div>
      </CardContent>
    </Card>
    <JournalEntriesSkeleton />
  </>
);

/** Anotações do diário: humor e ações, texto, data e hora. */
export const JournalEntriesSkeleton = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Carregando">
    {Array.from({ length: 3 }).map((_, i) => (
      <Card key={i} className="mb-4">
        <CardContent className="p-4">
          <div className="mb-3 flex h-8 items-center justify-between">
            <div className="flex items-center gap-2">
              <Skeleton className="h-6 w-6 rounded-full" />
              <Skeleton className="h-3.5 w-16" />
            </div>
            <div className="flex gap-4 pr-2">
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-4 w-4 rounded" />
            </div>
          </div>
          <div className="mb-4 space-y-3">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-3/4" />
          </div>
          <div className="flex h-4 items-center justify-between">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-10" />
          </div>
        </CardContent>
      </Card>
    ))}
  </div>
);

/** Suporte: formulário e o cartão "Informações importantes". */
export const SupportBodySkeleton = () => (
  <>
    <FormCardSkeleton fields={3} />
    <Card className="border-border/60">
      <CardContent className="space-y-2 p-4">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-3 w-3/4" />
        <Skeleton className="h-3 w-2/3" />
        <Skeleton className="h-3 w-4/5" />
      </CardContent>
    </Card>
  </>
);

/** Questionário (GAD-7/PHQ-9): introdução e perguntas com 4 opções. */
export const QuestionnaireFormSkeleton = () => (
  <>
    <IntroLinesSkeleton lines={3} />
    <Skeleton className="h-4 w-3/4" />
    {Array.from({ length: 3 }).map((_, i) => (
      <Card key={i} className="border-border/60">
        <CardContent className="space-y-3 p-4">
          <Skeleton className="h-4 w-4/5" />
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: 4 }).map((_, j) => (
              <Skeleton key={j} className="h-10 rounded-lg" />
            ))}
          </div>
        </CardContent>
      </Card>
    ))}
  </>
);

/** Planos de assinatura: título, plano atual e os cartões de plano com preço. */
export const SubscriptionPlansBodySkeleton = () => (
  <>
    <div className="flex flex-col items-center gap-2">
      <Skeleton className="h-6 w-44" />
      <Skeleton className="h-3 w-64" />
      <Skeleton className="h-3 w-48" />
      <Skeleton className="mt-2 h-3 w-60" />
    </div>
    <Card className="border-border/60">
      <CardContent className="space-y-4 p-5">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-28" />
          </div>
        </div>
        <Skeleton className="h-11 w-full rounded-lg" />
      </CardContent>
    </Card>
    <div className="grid gap-4 md:grid-cols-3 md:gap-5">
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i} className="border-border/60">
          <CardContent className="space-y-4 p-6">
            <div className="space-y-2">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-3 w-36" />
            </div>
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-11 w-full rounded-lg" />
            <div className="space-y-3 border-t border-border pt-4">
              {Array.from({ length: 5 }).map((_, j) => (
                <div key={j} className="flex items-center gap-2">
                  <Skeleton className="h-4 w-4 shrink-0 rounded-full" />
                  <Skeleton className="h-3 w-4/5" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  </>
);

/** Grupos de apoio: frase de abertura e cartões de grupo. */
export const SupportGroupsBodySkeleton = () => (
  <div className="space-y-6">
    <Skeleton className="mx-auto h-4 w-3/4" />
    <div className="space-y-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <Card key={i} className="border-border/60">
          <CardContent className="space-y-3 p-6">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      ))}
    </div>
  </div>
);

/** Perfil do paciente: identidade, Meu plano e as seções de opções. */
const ProfileRowsSkeleton = ({ rows }: { rows: number }) => (
  <div className="space-y-2">
    <Skeleton className="ml-1 h-3 w-24" />
    <Card className="overflow-hidden border-border/60 divide-y divide-border/60">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex min-h-[68px] items-center gap-4 px-4 py-3">
          <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
          <div className="space-y-2 min-w-0 flex-1">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-44" />
          </div>
          <Skeleton className="h-4 w-4 rounded shrink-0" />
        </div>
      ))}
    </Card>
  </div>
);

export const ProfileSkeleton = () => (
  <div className="w-full space-y-6 pb-4" aria-busy="true" aria-label="Carregando">
    <Card className="border-border/60">
      <div className="flex items-center gap-4 p-5">
        <Skeleton className="w-16 h-16 rounded-2xl shrink-0" />
        <div className="flex-1 min-w-0 space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-5 w-28 rounded-full" />
        </div>
      </div>
    </Card>

    {/* Meu plano: cabeçalho, benefícios e botão. */}
    <div className="space-y-2">
      <Skeleton className="ml-1 h-3 w-20" />
      <Card className="border-border/60">
        <div className="space-y-4 p-4">
          <div className="flex items-center gap-4">
            <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
            <div className="space-y-2 flex-1">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-52" />
            ))}
          </div>
          <Skeleton className="h-11 w-full rounded-md" />
        </div>
      </Card>
    </div>

    <ProfileRowsSkeleton rows={2} />
    <ProfileRowsSkeleton rows={4} />
    <ProfileRowsSkeleton rows={3} />
  </div>
);

/** Consultas: cartão "Agendar Nova Consulta" + próximas + histórico. */
export const AppointmentsSkeleton = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Carregando">
    <Card className="border-border/60">
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex flex-1 items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-lg" />
          <div className="space-y-2 flex-1">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3 w-56" />
          </div>
        </div>
        <Skeleton className="h-9 w-full rounded-lg sm:w-28" />
      </CardContent>
    </Card>
    <SkeletonSectionCard rows={2} accent="primary" />
    <SkeletonSectionCard rows={6} filters />
  </div>
);

/** Chat: cartão "Conversas" com a lista. */
export const ChatListSkeleton = () => (
  <Card className="rounded-2xl" aria-busy="true" aria-label="Carregando">
    <CardHeader className="border-b border-border">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-3 w-36" />
        </div>
      </div>
    </CardHeader>
    <CardContent className="pt-6">
      <ConversationRowsSkeleton />
    </CardContent>
  </Card>
);

/** Linhas da lista de conversas: foto, nome, última mensagem e horário. */
export const ConversationRowsSkeleton = () => (
  <div className="-mx-2 divide-y divide-border" aria-busy="true" aria-label="Carregando">
    {Array.from({ length: 4 }).map((_, i) => (
      <div key={i} className="flex items-center gap-3 px-2 py-3">
        <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-14" />
          </div>
          <Skeleton className="h-3 w-3/4" />
        </div>
      </div>
    ))}
  </div>
);

/** Notificações: lista de avisos. */
export const NotificationsBodySkeleton = () => (
  <div aria-busy="true" aria-label="Carregando">
    <div className="flex items-center justify-end gap-2 border-b border-border px-4 py-3">
      <Skeleton className="h-9 w-32 rounded-lg" />
      <Skeleton className="h-9 w-32 rounded-lg" />
    </div>
    <div className="space-y-3 px-4 py-6 md:px-0">
      {Array.from({ length: 5 }).map((_, i) => (
        <Card key={i} className="rounded-2xl">
          <CardContent className="flex gap-3 p-4">
            <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-5 w-1/2" />
              <div className="mt-2 space-y-2.5">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-1/3 md:hidden" />
              </div>
              <div className="mt-2 flex h-8 items-center">
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  </div>
);

/** Questionários: os dois cartões (GAD-7 e PHQ-9). */
export const QuestionnairesBodySkeleton = () => (
  <div className="space-y-4">
    <IconCardSkeleton withButton />
    <IconCardSkeleton withButton />
  </div>
);

/** Benefício da empresa: cartão com título, texto, campo e botão. */
export const CompanyBenefitBodySkeleton = () => (
  <Card className="border-border/60">
    <CardContent className="p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Skeleton className="h-5 w-5 rounded" />
        <Skeleton className="h-4 w-52" />
      </div>
      <IntroLinesSkeleton lines={2} />
      <div className="space-y-2">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
      <Skeleton className="h-10 w-full rounded-lg" />
    </CardContent>
  </Card>
);

/* ------------------------------------------------------------------ */
/* Psicólogo                                                           */
/* ------------------------------------------------------------------ */

/** Painel do psicólogo: cabeçalho colorido, 3 números, abas e lista. */
/** Título das telas do psicólogo (dentro do layout), com ação opcional à direita. */
const PsychologistTitleSkeleton = ({ action = false }: { action?: boolean }) => (
  <div className="flex items-start justify-between gap-3">
    <div className="space-y-2">
      <Skeleton className="h-7 w-44" />
      <Skeleton className="h-4 w-56" />
    </div>
    {action && <Skeleton className="h-10 w-28 rounded-md" />}
  </div>
);

/** Início do psicólogo: saudação, status do SOS e resumo das consultas. */
export const PsychologistDashboardSkeleton = () => (
  <div className="space-y-5 md:space-y-6" aria-busy="true" aria-label="Carregando">
    <PsychologistTitleSkeleton />
    <Card className="border-border/60">
      <CardContent className="flex items-center gap-4 p-4 sm:p-5">
        <Skeleton className="h-12 w-12 shrink-0 rounded-xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-52" />
          <Skeleton className="h-3 w-64" />
        </div>
        <Skeleton className="h-6 w-11 rounded-full" />
      </CardContent>
    </Card>
    <div className="space-y-2">
      <Skeleton className="ml-1 h-3 w-20" />
      <div className="grid grid-cols-3 gap-2 sm:gap-3 md:gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="border-border/60">
            <CardContent className="flex items-start justify-between gap-2 p-3 sm:p-5">
              <div className="space-y-2">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-7 w-8" />
              </div>
              <Skeleton className="hidden h-10 w-10 rounded-xl sm:block" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  </div>
);

/** Consultas do psicólogo: título, abas e a lista. */
export const PsychologistConsultationsSkeleton = () => (
  <div className="space-y-5" aria-busy="true" aria-label="Carregando">
    <PsychologistTitleSkeleton />
    <Skeleton className="h-11 w-full rounded-lg" />
    <SkeletonSectionCard rows={3} accent="primary" />
  </div>
);

/** Perfil do psicólogo: identidade, perfil profissional e as seções de opções. */
export const PsychologistProfileBodySkeleton = () => (
  <div className="w-full space-y-6" aria-busy="true" aria-label="Carregando">
    <Card className="border-border/60">
      <div className="flex items-center gap-4 p-5">
        <Skeleton className="h-16 w-16 shrink-0 rounded-2xl" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-5 w-32 rounded-full" />
        </div>
      </div>
    </Card>
    <div className="space-y-2">
      <Skeleton className="ml-1 h-3 w-32" />
      <FormCardSkeleton fields={3} title={false} />
    </div>
    <ProfileRowsSkeleton rows={2} />
    <ProfileRowsSkeleton rows={2} />
    <ProfileRowsSkeleton rows={2} />
    <ProfileRowsSkeleton rows={3} />
  </div>
);

/** Agenda com o título da tela (o corpo está logo abaixo). */
export const PsychologistAvailabilitySkeleton = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Carregando">
    <PsychologistTitleSkeleton action />
    <PsychologistAvailabilityBodySkeleton />
  </div>
);

/** Pagamentos com o título da tela. */
export const PsychologistPaymentsSkeleton = () => (
  <div className="w-full space-y-6" aria-busy="true" aria-label="Carregando">
    <PsychologistTitleSkeleton action />
    <PsychologistPaymentsBodySkeleton />
  </div>
);

/** Notificações do psicólogo com o título da tela. */
export const PsychologistNotificationsSkeleton = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Carregando">
    <PsychologistTitleSkeleton />
    <NotificationsBodySkeleton />
  </div>
);

/** Minha Agenda: aviso, férias, os 7 dias e as regras. */
export const PsychologistAvailabilityBodySkeleton = () => (
  <>
    <Card className="border-border/60">
      <CardContent className="p-4">
        <IntroLinesSkeleton lines={4} />
      </CardContent>
    </Card>
    <Card className="border-border/60">
      <CardContent className="p-4 space-y-3">
        <Skeleton className="h-4 w-20" />
        <IntroLinesSkeleton lines={2} />
        <div className="flex gap-2">
          <Skeleton className="h-10 flex-1 rounded-lg" />
          <Skeleton className="h-10 flex-1 rounded-lg" />
        </div>
      </CardContent>
    </Card>
    <div className="space-y-2">
      {Array.from({ length: 7 }).map((_, i) => (
        <Card key={i} className="border-border/60">
          <CardContent className="p-4 flex items-center justify-between">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </CardContent>
        </Card>
      ))}
    </div>
  </>
);

/** Meus pagamentos: a receber, recebido, detalhamento e Pix. */
export const PsychologistPaymentsBodySkeleton = () => (
  <>
    {Array.from({ length: 2 }).map((_, i) => (
      <Card key={i} className="border-border/60">
        <CardContent className="p-4 flex items-start justify-between">
          <div className="space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-3 w-36" />
          </div>
          <Skeleton className="h-10 w-10 rounded-lg" />
        </CardContent>
      </Card>
    ))}
    <Card className="border-border/60">
      <CardContent className="p-4 space-y-3">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-3 w-3/4" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 rounded-xl border border-border/60 p-3">
            <Skeleton className="h-8 w-8 rounded-lg shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="h-5 w-6 rounded-full" />
          </div>
        ))}
      </CardContent>
    </Card>
    <Card className="border-border/60">
      <CardContent className="p-4 space-y-3">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-16 w-full rounded-lg" />
      </CardContent>
    </Card>
  </>
);

/* ------------------------------------------------------------------ */
/* Chamada de vídeo e admin                                            */
/* ------------------------------------------------------------------ */

/** Sala de vídeo (SOS e consulta) enquanto a chamada é preparada. */
export const CallSkeleton = () => (
  <div className="min-h-screen bg-background flex flex-col" aria-busy="true" aria-label="Preparando a chamada">
    <div className="bg-brand p-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <Skeleton className="h-10 w-10 rounded-full bg-white/25" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-32 bg-white/25" />
          <Skeleton className="h-3 w-24 bg-white/25" />
        </div>
      </div>
      <Skeleton className="h-6 w-16 rounded-full bg-white/25" />
    </div>
    <div className="flex-1 p-4 flex flex-col gap-4">
      <Skeleton className="flex-1 min-h-[50vh] w-full rounded-2xl" />
      <div className="flex justify-center gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-12 rounded-full" />
        ))}
      </div>
    </div>
  </div>
);

/** Painel do admin: barra superior, números e seções. */
/** Conteúdo da visão geral do admin: título, números e os dois cartões. */
export const AdminDashboardBodySkeleton = () => (
  <div className="space-y-5" aria-busy="true" aria-label="Carregando">
    <div className="space-y-2">
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-4 w-64" />
    </div>
    <SkeletonStatsGrid count={6} columns="grid-cols-2 md:grid-cols-3" compact />
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <SkeletonSectionCard rows={3} />
      <SkeletonSectionCard rows={2} />
    </div>
  </div>
);

/** Painel do admin enquanto o código da tela baixa: o layout inteiro, sem dados. */
export const AdminDashboardSkeleton = ({ children = <AdminDashboardBodySkeleton /> }: { children?: ReactNode }) => (
  <div className="min-h-screen bg-background" aria-busy="true" aria-label="Carregando">
    <div className="hidden md:fixed md:inset-y-0 md:flex md:w-64 md:flex-col md:gap-3 md:border-r md:border-sidebar-border md:bg-sidebar md:p-5">
      <Skeleton className="mx-auto h-16 w-16 rounded-full" />
      {Array.from({ length: 8 }).map((_, i) => (
        <Skeleton key={i} className="h-9 w-full rounded-lg" />
      ))}
    </div>
    <div className="md:pl-64">
      <div className="flex h-16 items-center justify-between border-b border-border bg-card/80 px-4">
        <Skeleton className="h-8 w-8 rounded-full md:w-40 md:rounded-md" />
        <Skeleton className="h-7 w-28" />
        <Skeleton className="h-8 w-8 rounded-full" />
      </div>
      <div className="px-4 py-4 sm:px-6 md:page-gutter md:py-6">
        {children}
      </div>
    </div>
  </div>
);

/** Endereço sem skeleton próprio (inexistente): só o fundo, sem conteúdo falso. */
export const PublicPageSkeleton = () => <div className="min-h-screen bg-background" aria-busy="true" aria-label="Carregando" />;

/** Login, tipo de conta e cadastros (AuthLayout): painel da marca no computador, marca e formulário. */
export const AuthSkeleton = ({ fields = 2, width = "sm", cards = false }: { fields?: number; width?: "sm" | "md" | "lg"; cards?: boolean }) => (
  <div
    className="min-h-screen lg:grid lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]"
    aria-busy="true"
    aria-label="Carregando"
  >
    <div className="sticky top-0 hidden h-screen flex-col justify-between self-start bg-[linear-gradient(150deg,#4749F9,hsl(239_70%_45%))] p-10 lg:flex xl:p-14">
      <Skeleton className="h-11 w-36 rounded-xl bg-white/20" />
      <div className="max-w-md space-y-4">
        <Skeleton className="h-10 w-full bg-white/20" />
        <Skeleton className="h-10 w-2/3 bg-white/20" />
        <Skeleton className="h-5 w-3/4 bg-white/20" />
      </div>
      <Skeleton className="h-12 w-72 rounded-2xl bg-white/20" />
    </div>
    <div className="flex min-h-screen flex-col">
      <div className="flex h-16 items-center justify-between px-4 sm:px-8">
        <Skeleton className="h-4 w-16" />
      </div>
      <div className={`flex flex-1 flex-col items-center px-4 pb-10 pt-2 sm:px-8 lg:py-10 ${fields > 3 ? "" : "lg:justify-center"}`}>
        <div className={`w-full ${{ sm: "max-w-[26rem]", md: "max-w-xl", lg: "max-w-2xl" }[width]}`}>
          <div className="mb-8 flex h-12 items-center justify-center gap-2.5 lg:hidden">
            <Skeleton className="h-12 w-12 rounded-full" />
            <Skeleton className="h-7 w-24" />
          </div>
          <div className="mb-8 flex flex-col items-center gap-3 lg:items-start">
            <Skeleton className="h-8 w-4/5" />
            <Skeleton className="h-4 w-3/5" />
          </div>
          {cards ? (
            <div className="grid gap-4">
              {[0, 1].map((i) => (
                <div key={i} className="flex gap-4 rounded-3xl border border-border bg-card p-5 sm:p-6">
                  <Skeleton className="h-12 w-12 shrink-0 rounded-2xl" />
                  <div className="flex-1 space-y-2.5">
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-6 w-40 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              {Array.from({ length: fields }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-12 w-full rounded-xl" />
                </div>
              ))}
              <Skeleton className="h-12 w-full rounded-xl" />
            </div>
          )}
        </div>
      </div>
    </div>
  </div>
);

/** Logo e um cartão no meio da tela (nova senha, código do admin, envio do CRP). */
export const CenteredCardSkeleton = () => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4" aria-busy="true" aria-label="Carregando">
    <div className="w-full max-w-md space-y-8">
      <Skeleton className="mx-auto h-24 w-24 rounded-full" />
      <FormCardSkeleton fields={2} />
    </div>
  </div>
);

/** Termos e Política: "Voltar" e o texto corrido. */
export const LegalDocumentSkeleton = () => (
  <div className="min-h-screen space-y-4 bg-background px-4 py-6 md:page-gutter" aria-busy="true" aria-label="Carregando">
    <Skeleton className="m-2 h-5 w-20" />
    <Card className="border-0 shadow-calm">
      <CardContent className="space-y-6 p-6">
        <Skeleton className="h-7 w-3/4" />
        {[3, 5, 4, 5].map((lines, i) => (
          <div key={i} className="space-y-3">
            {i > 0 && <Skeleton className="h-4 w-40" />}
            <IntroLinesSkeleton lines={lines} />
          </div>
        ))}
      </CardContent>
    </Card>
  </div>
);

/** Meu CRP (psicólogo), dentro do layout: título e o cartão. */
export const PsychologistCrpSkeleton = () => (
  <div className="mx-auto w-full max-w-xl space-y-4 md:max-w-none" aria-busy="true" aria-label="Carregando">
    <PsychologistTitleSkeleton />
    <FormCardSkeleton fields={2} />
  </div>
);

export { SkeletonList };
