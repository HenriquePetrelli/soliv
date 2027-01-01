import { ArrowUpRight, LayoutDashboard } from "lucide-react";
import { useNavigate } from "react-router-dom";
import MoodCheckIn from "@/components/home/MoodCheckIn";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { MOOD_HEIGHT_VAR } from "@/components/home/homeStrip";
import { useLegalGateStatus } from "@/lib/legalGateStatus";
import { useIdentityVerification } from "@/contexts/IdentityVerificationContext";
import HomeResources from '@/components/home/HomeResources';
import HomeHabitsCard from "@/components/habits/HomeHabitsCard";
import { supabase } from "@/integrations/supabase/client";
import { forgetPatientHomeRow, getPatientHomeRow } from '@/lib/patientHomeRow';
import { useAuth } from "@/contexts/AuthContext";
import { useLocalToday } from "@/hooks/useLocalToday";
import { localDateString } from "@/lib/habits";
import { toast } from 'sonner';
import ActiveCallBanner from "@/components/sos/ActiveCallBanner";
import HomeAllowanceLine from "@/components/home/HomeAllowanceLine";
import { HomeSkeleton } from "@/components/skeletons/PageSkeletons";
import { useCompanyBenefit } from "@/hooks/useCompanyBenefit";
import { useOptionalSubscription } from "@/contexts/SubscriptionContext";
import { homeLayoutHint } from "@/lib/homeLayoutHint";
import { finishHomeSplash } from "@/lib/homeSplash";

/** Saldo e hábitos lentos não seguram a tela inicial além disto. */
const EXTRAS_MAX_WAIT_MS = 4_000;

// As janelas das metas da semana ficam fechadas na maior parte das aberturas:
// o código delas (com a biblioteca de animação, uns 36 KB) só baixa quando
// uma vai abrir, em vez de atrasar toda tela inicial.
const WeeklyGoalModal = lazy(() => import("@/components/goals/WeeklyGoalModal").then((m) => ({ default: m.WeeklyGoalModal })));
const GoalSelectionModal = lazy(() => import("@/components/goals/GoalSelectionModal").then((m) => ({ default: m.GoalSelectionModal })));



const HomeContent = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const userProfile = user;
  const [moodEnabled, setMoodEnabled] = useState(true);
  // O humor vale só no dia em que foi registrado: à meia-noite (horário do
  // aparelho, o mesmo usado ao gravar) a pergunta volta, mesmo com o app aberto.
  const today = useLocalToday();
  const [lastMood, setLastMood] = useState<{ value: number | null; date: string | null }>({ value: null, date: null });
  const todayMoodValue = lastMood.date === today ? lastMood.value : null;
  const [isLoading, setIsLoading] = useState(true);
  // O saldo, o humor e os hábitos aparecem juntos: antes o saldo e os hábitos
  // chegavam depois e empurravam a tela já aberta.
  const subscriptionLoading = useOptionalSubscription()?.loading ?? false;
  const [habitsLoaded, setHabitsLoaded] = useState(false);
  const handleHabitsLoaded = useCallback(() => setHabitsLoaded(true), []);
  const [waitedEnough, setWaitedEnough] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaitedEnough(true), EXTRAS_MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  // Uma vez pronta, não volta para o skeleton (ex.: saldo conferido de novo).
  const [ready, setReady] = useState(false);
  const readyNow = !isLoading && (waitedEnough || (!subscriptionLoading && habitsLoaded));
  useEffect(() => {
    if (!readyNow) return;
    setReady(true);
    finishHomeSplash();
  }, [readyNow]);
  // A modal de identidade vem primeiro; a das metas espera ela fechar.
  const { promptOpen: identityPromptOpen } = useIdentityVerification();
  const [showWeeklyGoalModal, setShowWeeklyGoalModal] = useState(false);
  const [showGoalSelection, setShowGoalSelection] = useState(false);
  // A janela das metas da semana espera o aceite dos Termos, para não abrir por cima dele.
  const legalGateStatus = useLegalGateStatus();
  const [weeklyGoalModalMounted, setWeeklyGoalModalMounted] = useState(false);
  const [goalSelectionMounted, setGoalSelectionMounted] = useState(false);
  useEffect(() => {
    if (showWeeklyGoalModal) setWeeklyGoalModalMounted(true);
  }, [showWeeklyGoalModal]);
  useEffect(() => {
    if (showGoalSelection) setGoalSelectionMounted(true);
  }, [showGoalSelection]);

  useEffect(() => {
    if (!user?.id) return;
    const loadHomeData = async () => {
      setIsLoading(true);
      await checkTodayMood();
      setIsLoading(false);
    };
    
    loadHomeData();

    // Listen for mood toggle changes
    const handleMoodToggleChange = (event: CustomEvent) => {
      setMoodEnabled(event.detail.enabled);
    };

    window.addEventListener('moodToggleChanged', handleMoodToggleChange as EventListener);
    return () => {
      window.removeEventListener('moodToggleChanged', handleMoodToggleChange as EventListener);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- roda só quando os valores listados mudam (as funções são recriadas a cada render)
  }, [user?.id]);

  // "Meus hábitos" fechado acompanha a altura do cartão de humor ao lado, que
  // muda ao abrir e fechar as opções (ver MATCH_MOOD_HEIGHT).
  const gridRef = useRef<HTMLDivElement>(null);
  const moodRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const grid = gridRef.current;
    const mood = moodRef.current;
    if (!grid || !mood || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => grid.style.setProperty(MOOD_HEIGHT_VAR, `${mood.offsetHeight}px`));
    observer.observe(mood);
    return () => {
      observer.disconnect();
      grid.style.removeProperty(MOOD_HEIGHT_VAR);
    };
  }, [ready, moodEnabled]);

  const checkTodayMood = async () => {
    try {
      if (!user) return;

      // Já pedida na tela de login, junto com o tipo da conta (patientHomeRow).
      const { data: patientData } = await getPatientHomeRow(user.id);

      // Check if mood tracking is enabled
      setMoodEnabled(patientData?.daily_mood_enabled !== false);

      // Verificar se deve mostrar a janela das metas da semana
      if (patientData?.show_weekly_goal_modal && patientData?.show_goal_modal) {
        // O código da janela já começa a baixar durante a espera.
        void import("@/components/goals/WeeklyGoalModal");
        setTimeout(() => setShowWeeklyGoalModal(true), 500);
      }

      setLastMood({ value: patientData?.last_mood_value ?? null, date: patientData?.last_mood_date ?? null });
    } catch (error) {
      console.error('Error checking today mood:', error);
    }
  };

  const handleCloseWeeklyGoalModal = async () => {
    setShowWeeklyGoalModal(false);
    // Atualizar a flag no banco para não mostrar mais nesta semana
    if (userProfile?.id) {
      try {
        forgetPatientHomeRow();
        await supabase
          .from('patients')
          .update({ show_weekly_goal_modal: false })
          .eq('user_id', userProfile.id);
      } catch (error) {
        console.error('Error updating weekly goal modal preference:', error);
      }
    }
  };

  const handleAddGoals = () => {
    setShowWeeklyGoalModal(false);
    setShowGoalSelection(true);
  };

  const handleDontShowAgain = async () => {
    setShowWeeklyGoalModal(false);
    if (userProfile?.id) {
      try {
        forgetPatientHomeRow();
        await supabase
          .from('patients')
          .update({ show_goal_modal: false, show_weekly_goal_modal: false })
          .eq('user_id', userProfile.id);
        toast.success('Você poderá reativar essa opção nas configurações do perfil.');
      } catch (error) {
        console.error('Error updating goal modal preference:', error);
        toast.error('Erro ao atualizar preferência');
      }
    }
  };

  const handleGoalsAdded = async () => {
    setShowGoalSelection(false);
    // Atualizar show_weekly_goal_modal para false após escolher as metas
    if (userProfile?.id) {
      try {
        forgetPatientHomeRow();
        await supabase
          .from('patients')
          .update({ show_weekly_goal_modal: false })
          .eq('user_id', userProfile.id);
      } catch (error) {
        console.error('Error updating weekly goal modal:', error);
      }
    }
    toast.success('Metas da semana escolhidas!');
  };

  // O skeleton da próxima visita repete os blocos que esta mostrou.
  useEffect(() => {
    if (ready) homeLayoutHint.moodEnabled = moodEnabled;
  }, [ready, moodEnabled]);

  const handleMoodSelected = (value: number) => {
    setLastMood({ value, date: localDateString() });
  };

  // Gestor do RH: atalho para o Portal da empresa no topo da Home.
  const { managedOrganizationIds } = useCompanyBenefit();

  return (
    <>
    {!ready && <HomeSkeleton />}
    {/* Montada desde já (escondida), para os hábitos carregarem junto com o resto. */}
    <div className={ready ? "flex w-full flex-col gap-3" : "hidden"}>
      <HomeAllowanceLine />
      <ActiveCallBanner />

      {managedOrganizationIds.length > 0 && (
        <button
          type="button"
          onClick={() => navigate('/empresa')}
          className="group flex w-full items-center gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-left shadow-sm transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99] lg:p-5"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <LayoutDashboard className="h-6 w-6" strokeWidth={2.25} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-primary lg:text-base">Portal da empresa</span>
            <span className="mt-0.5 block text-xs text-foreground/70 lg:text-sm">Vagas, código de convite e uso geral</span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-primary opacity-60 transition-opacity group-hover:opacity-100" aria-hidden="true" />
        </button>
      )}

      {/* Tela larga (1280px+): à esquerda o humor e os recursos; à direita,
          "Meus hábitos": vem aberto, um painel de 340px com todos os
          hábitos; fechado é uma faixa estreita com botão. Com o humor na tela, a coluna
          começa alinhada ao card de humor; sem ele, ao topo dos cards de
          recursos (pt-10 = título "Seus recursos", fixo em 28px, + margem de 12px). Abaixo
          disso (a nav lateral já ocupa 256px): um embaixo do outro (humor,
          hábitos, recursos).
          Topo, humor e hábitos ficam a 12px um do outro; "Seus recursos", que é
          outro bloco, mantém uma margem a mais.
          Sem hábitos, a área deles fica vazia e a grade volta a ter uma coluna. */}
      <div
        ref={gridRef}
        className={`grid grid-cols-1 gap-x-6 gap-y-3 xl:grid-cols-[minmax(0,1fr)_auto] xl:[&:has(>[data-slot=habitos]:empty)]:grid-cols-1 ${
          moodEnabled ? 'xl:grid-rows-[auto_1fr]' : ''
        }`}
      >
        {moodEnabled && (
          <div ref={moodRef} className="min-w-0 self-start">
            <MoodCheckIn currentValue={todayMoodValue} onMoodSelected={handleMoodSelected} />
          </div>
        )}

        <div
          data-slot="habitos"
          className={`min-w-0 empty:hidden xl:col-start-2 xl:row-start-1 ${moodEnabled ? 'xl:row-span-2' : 'xl:pt-10'}`}
        >
          <HomeHabitsCard panelOnDesktop onLoaded={handleHabitsLoaded} />
        </div>

        <section
          aria-labelledby="recursos-titulo"
          className={`mt-2 min-w-0 self-start lg:mt-3 xl:col-start-1 ${moodEnabled ? 'xl:row-start-2' : 'xl:row-start-1 xl:mt-0'}`}
        >
          <h2 id="recursos-titulo" className="mb-3 text-base font-semibold text-foreground lg:h-7 lg:text-lg lg:leading-7">
            Seus recursos
          </h2>
          <HomeResources />
        </section>
      </div>

        <Suspense fallback={null}>
          {/* Montadas a partir da primeira vez que vão abrir (e mantidas, para
              a animação de fechar). */}
          {weeklyGoalModalMounted && (
            <WeeklyGoalModal
              open={ready && showWeeklyGoalModal && legalGateStatus === "clear" && !identityPromptOpen}
              onOpenChange={handleCloseWeeklyGoalModal}
              onAddGoals={handleAddGoals}
              onDontShowAgain={handleDontShowAgain}
            />
          )}

          {goalSelectionMounted && (
            <GoalSelectionModal
              open={showGoalSelection}
              onOpenChange={setShowGoalSelection}
              onGoalsAdded={handleGoalsAdded}
            />
          )}
        </Suspense>
    </div>
    </>
  );
};

export default HomeContent;