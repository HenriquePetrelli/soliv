import {
  Users2,
  Activity,
  Headphones,
  BookOpen,
  ShieldCheck,
  Sprout,
  ArrowUpRight,
  LayoutDashboard,
  type LucideIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import MoodCheckIn from "@/components/home/MoodCheckIn";
import { lazy, Suspense, useEffect, useState } from "react";
import { useLegalGateStatus } from "@/lib/legalGateStatus";
import { useIdentityVerification } from "@/contexts/IdentityVerificationContext";
import HomeHabitsCard from "@/components/habits/HomeHabitsCard";
import { supabase } from "@/integrations/supabase/client";
import { forgetPatientHomeRow, getPatientHomeRow } from '@/lib/patientHomeRow';
import { useAuth } from "@/contexts/AuthContext";
import { toast } from 'sonner';
import ActiveCallBanner from "@/components/sos/ActiveCallBanner";
import HomeAllowanceLine from "@/components/home/HomeAllowanceLine";
import { HomeSkeleton } from "@/components/skeletons/PageSkeletons";
import { useCompanyBenefit } from "@/hooks/useCompanyBenefit";

// As janelas das metas da semana ficam fechadas na maior parte das aberturas:
// o código delas (com a biblioteca de animação, uns 36 KB) só baixa quando
// uma vai abrir, em vez de atrasar toda tela inicial.
const WeeklyGoalModal = lazy(() => import("@/components/goals/WeeklyGoalModal").then((m) => ({ default: m.WeeklyGoalModal })));
const GoalSelectionModal = lazy(() => import("@/components/goals/GoalSelectionModal").then((m) => ({ default: m.GoalSelectionModal })));



/*
 * Atalhos de "Seus recursos". As cores de cada um (fundo, borda, quadrado do
 * ícone, ícone e título) são variáveis do tema em index.css (--res-*).
 */
const RESOURCES: { icon: LucideIcon; title: string; subtitle: string; to: string; tone: string }[] = [
  { icon: Activity, title: "Respiração Guiada", subtitle: "Exercícios de relaxamento", to: "/breathing", tone: "breath" },
  { icon: Headphones, title: "Sons Terapêuticos", subtitle: "Áudios calmantes", to: "/sounds", tone: "sounds" },
  { icon: BookOpen, title: "Meu Diário", subtitle: "Registros pessoais", to: "/journal", tone: "journal" },
  { icon: ShieldCheck, title: "Plano de Segurança", subtitle: "O que ajuda nas crises e quem chamar", to: "/safety-plan", tone: "safety" },
  { icon: Users2, title: "Grupos de Apoio", subtitle: "Suporte da comunidade", to: "/support-groups", tone: "groups" },
  { icon: Sprout, title: "Melhorar hábitos", subtitle: "Água, sono, remédio, menos tempo de tela e mais", to: "/habitos", tone: "habits" },
];

const HomeContent = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const userProfile = user;
  const [moodEnabled, setMoodEnabled] = useState(true);
  const [todayMoodValue, setTodayMoodValue] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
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

  const checkTodayMood = async () => {
    try {
      if (!user) return;

      const today = new Date().toISOString().split('T')[0];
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

      // Reset mood daily at 00:01 Brazil time
      if (!patientData?.last_mood_date || patientData.last_mood_date !== today) {
        setTodayMoodValue(null);
      } else {
        setTodayMoodValue(patientData.last_mood_value);
      }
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

  const handleMoodSelected = (value: number) => {
    setTodayMoodValue(value);
  };

  // Gestor do RH: atalho para o Portal da empresa no topo da Home.
  const { managedOrganizationIds } = useCompanyBenefit();

  if (isLoading) {
    return <HomeSkeleton />;
  }

  return (
    <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-3">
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
          "Meus hábitos": fechado é uma faixa estreita com botão; aberto, um
          painel de 340px com todos os hábitos. Com o humor na tela, a coluna
          começa alinhada ao card de humor; sem ele, ao topo dos cards de
          recursos (pt-10 = título "Seus recursos", fixo em 28px, + margem de 12px). Abaixo
          disso (a nav lateral já ocupa 256px): um embaixo do outro (humor,
          hábitos fechado, recursos).
          Topo, humor e hábitos ficam a 12px um do outro; "Seus recursos", que é
          outro bloco, mantém uma margem a mais.
          Sem hábitos, a área deles fica vazia e a grade volta a ter uma coluna. */}
      <div
        className={`grid grid-cols-1 gap-x-6 gap-y-3 xl:grid-cols-[minmax(0,1fr)_auto] xl:[&:has(>[data-slot=habitos]:empty)]:grid-cols-1 ${
          moodEnabled ? 'xl:grid-rows-[auto_1fr]' : ''
        }`}
      >
        {moodEnabled && <MoodCheckIn currentValue={todayMoodValue} onMoodSelected={handleMoodSelected} />}

        <div
          data-slot="habitos"
          className={`min-w-0 empty:hidden xl:col-start-2 xl:row-start-1 ${moodEnabled ? 'xl:row-span-2' : 'xl:pt-10'}`}
        >
          <HomeHabitsCard panelOnDesktop />
        </div>

        <section
          aria-labelledby="recursos-titulo"
          className={`mt-2 min-w-0 self-start lg:mt-3 xl:col-start-1 ${moodEnabled ? 'xl:row-start-2' : 'xl:row-start-1 xl:mt-0'}`}
        >
          <h2 id="recursos-titulo" className="mb-3 text-base font-semibold text-foreground lg:h-7 lg:text-lg lg:leading-7">
            Seus recursos
          </h2>
          <ul className="grid auto-rows-fr grid-cols-2 gap-3 lg:gap-4">
            {RESOURCES.map(({ icon: Icon, title, subtitle, to, tone }) => (
              <li key={to}>
                <button
                  type="button"
                  onClick={() => navigate(to)}
                  className={`group flex h-full w-full rounded-2xl border text-left shadow-xs transition-[transform,box-shadow] duration-200 hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring
                    min-h-[104px] flex-col items-start gap-2 p-3.5
                    lg:min-h-0 lg:flex-row lg:items-center lg:gap-4 lg:p-5`}
                  style={{
                    backgroundColor: `hsl(var(--res-${tone}-bg))`,
                    borderColor: `hsl(var(--res-${tone}-border))`,
                  }}
                >
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-xl lg:h-12 lg:w-12"
                    style={{ backgroundColor: `hsl(var(--res-${tone}-tile))`, color: `hsl(var(--res-${tone}-icon))` }}
                  >
                    <Icon className="h-5 w-5 lg:h-6 lg:w-6" strokeWidth={2.25} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className="block text-sm font-semibold leading-tight lg:text-base"
                      style={{ color: `hsl(var(--res-${tone}-fg))` }}
                    >
                      {title}
                    </span>
                    <span className="mt-0.5 text-xs leading-snug text-foreground/70 line-clamp-2 lg:mt-1 lg:text-sm">
                      {subtitle}
                    </span>
                  </span>
                  <ArrowUpRight
                    className="hidden h-4 w-4 shrink-0 opacity-60 transition-opacity group-hover:opacity-100 lg:block"
                    style={{ color: `hsl(var(--res-${tone}-fg))` }}
                    aria-hidden="true"
                  />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

        <Suspense fallback={null}>
          {/* Montadas a partir da primeira vez que vão abrir (e mantidas, para
              a animação de fechar). */}
          {weeklyGoalModalMounted && (
            <WeeklyGoalModal
              open={showWeeklyGoalModal && legalGateStatus === "clear" && !identityPromptOpen}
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
  );
};

export default HomeContent;