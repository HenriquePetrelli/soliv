import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import SplashScreen from "@/components/SplashScreen";
import PatientBottomNav from "@/components/PatientBottomNav";
import PsychologistBottomNav from "@/components/psychologist/layout/PsychologistBottomNav";
import { SkeletonSectionCard } from "@/components/skeletons/Skeletons";
import { INSTRUMENTS } from "@/lib/screenings";
import { HABIT_CATALOG, type HabitKind } from "@/lib/habits";
import { soundsData } from "@/data/soundsData";
import { AchievementsSkeleton, ActivityHistorySkeleton, StatisticsSkeleton } from "@/components/skeletons/ProgressSkeletons";
import {
  AdminDashboardSkeleton,
  AppointmentsSkeleton,
  AuthSkeleton,
  BreathingBodySkeleton,
  CallSkeleton,
  CardListSkeleton,
  CenteredCardSkeleton,
  ChatListSkeleton,
  CompanyBenefitBodySkeleton,
  CompanyPortalBodySkeleton,
  FormCardSkeleton,
  HabitCatalogSkeleton,
  HabitDetailSkeleton,
  HabitFormSkeleton,
  HabitsListSkeleton,
  HomeSkeleton,
  IconCardSkeleton,
  IntroLinesSkeleton,
  JournalBodySkeleton,
  LegalDocumentSkeleton,
  MindfulEatingBodySkeleton,
  NotificationsBodySkeleton,
  ProfileSkeleton,
  PsychologistAvailabilitySkeleton,
  PsychologistConsultationsSkeleton,
  PsychologistCrpSkeleton,
  PsychologistDashboardSkeleton,
  PsychologistNotificationsSkeleton,
  PsychologistPaymentsSkeleton,
  PsychologistProfileBodySkeleton,
  PublicPageSkeleton,
  QuestionnaireFormSkeleton,
  SafetyPlanEditorSkeleton,
  SafetyPlanListSkeleton,
  SafetyPlanViewSkeleton,
  QuestionnairesBodySkeleton,
  ScreenSkeleton,
  SoundFeedbackSkeleton,
  SoundListSkeleton,
  SoundPlayerSkeleton,
  SoundsBodySkeleton,
  SubscriptionPlansBodySkeleton,
  SubscriptionResultSkeleton,
  SupportBodySkeleton,
  SupportGroupDetailSkeleton,
  SupportGroupsBodySkeleton,
} from "@/components/skeletons/PageSkeletons";

/** Título do formulário de um tipo de hábito ("Beber água"); vazio se o tipo não existe. */
const habitTitle = (kind: string) => HABIT_CATALOG[kind as HabitKind]?.title ?? "";

/** Nome da categoria ou playlist de sons, como no cabeçalho da tela. */
const soundGroupTitle = (group: "categories" | "subcategories", id: string) =>
  (soundsData[group] as Record<string, { title: string }>)[id]?.title ?? "";

/** Nome do som aberto no player. */
const soundTitle = (id: string) => {
  for (const group of [soundsData.categories, soundsData.subcategories] as Record<string, { sounds: { id: string; name: string }[] }>[]) {
    for (const entry of Object.values(group)) {
      const found = entry.sounds.find((sound) => sound.id === id);
      if (found) return found.name;
    }
  }
  return "";
};

/** A barra de baixo fica no lugar durante o carregamento, como na tela pronta. */
const screen = (title: string, body: ReactNode, nav: ReactNode = <PatientBottomNav />) => (
  <>
    <ScreenSkeleton title={title}>
      {body}
    </ScreenSkeleton>
    {nav}
  </>
);

/** Telas sem barra de baixo (planos, player, SOS, dados da conta). */
const screenWithoutNav = (title: string, body: ReactNode) => screen(title, body, null);

/**
 * Skeleton de cada endereço, na ordem: o primeiro que casa vale. Endereço sem
 * entrada (inexistente) mostra só o fundo, nunca o skeleton de outra tela; o
 * teste de rotas garante que toda tela do app tem a sua.
 */
const skeletonRoutes: { match: RegExp; render: (pathname: string) => ReactNode }[] = [
  // Públicas. A apresentação mostra a própria abertura.
  { match: /^\/$/, render: () => <SplashScreen /> },
  { match: /^\/entrar/, render: () => <AuthSkeleton /> },
  { match: /^\/signup-type/, render: () => <AuthSkeleton width="md" cards /> },
  { match: /^\/patient-signup/, render: () => <AuthSkeleton fields={6} width="md" /> },
  { match: /^\/psychologist-signup/, render: () => <AuthSkeleton fields={6} width="lg" /> },
  { match: /^\/(termos|privacidade)/, render: () => <LegalDocumentSkeleton /> },
  { match: /^\/(psicologo\/concluir-cadastro|psicologo\/reenviar-crp|admin\/verificacao|reset-password)/, render: () => <CenteredCardSkeleton /> },

  // Paciente, telas com a barra do app (sem cabeçalho colorido).
  { match: /^\/home\/?$/, render: () => <HomeSkeleton /> },
  { match: /^\/profile\/?$/, render: () => <ProfileSkeleton /> },
  { match: /^\/appointments\/?$/, render: () => <AppointmentsSkeleton /> },
  { match: /^\/chat\/?$/, render: () => <ChatListSkeleton /> },
  { match: /^\/statistics\/activity-history/, render: () => screen("Histórico completo", <ActivityHistorySkeleton />) },
  { match: /^\/statistics\/consultations/, render: () => screen("Histórico de consultas", <><div className="grid grid-cols-2 gap-2"><Skeleton className="h-11 rounded-full" /><Skeleton className="h-11 rounded-full" /></div><SkeletonSectionCard rows={6} accent="muted" filters /></>) },
  { match: /^\/statistics\/?$/, render: () => <StatisticsSkeleton /> },
  { match: /^\/notifications\/?$/, render: () => <NotificationsBodySkeleton /> },

  // Paciente, telas com cabeçalho colorido.
  { match: /^\/habitos\/?$/, render: () => screen("Meus hábitos", <><IntroLinesSkeleton lines={1} /><HabitsListSkeleton /></>) },
  { match: /^\/habitos\/novo\/?$/, render: () => screen("Adicionar hábito", <HabitCatalogSkeleton />) },
  { match: /^\/habitos\/novo\/[^/]+\/?$/, render: (pathname) => screen(habitTitle(pathname.split("/")[3]), <HabitFormSkeleton />) },
  { match: /^\/habitos\/[^/]+\/editar\/?$/, render: () => screen("Editar hábito", <HabitFormSkeleton />) },
  { match: /^\/habitos\//, render: () => screen("Hábito", <HabitDetailSkeleton />) },
  { match: /^\/journal/, render: () => screen("Meu Diário", <JournalBodySkeleton />) },
  { match: /^\/support-groups/, render: () => screen("Grupos de Apoio", <SupportGroupsBodySkeleton />) },
  { match: /^\/support-group\//, render: () => screen("Grupo de Apoio", <SupportGroupDetailSkeleton />) },
  { match: /^\/safety-plan\/?$/, render: () => screen("Planos de segurança", <><IntroLinesSkeleton lines={3} /><Skeleton className="h-11 w-full rounded-lg" /><SafetyPlanListSkeleton /></>) },
  { match: /^\/safety-plan\/[^/]+\/ver\/?$/, render: () => screen("Plano de segurança", <SafetyPlanViewSkeleton />) },
  { match: /^\/safety-plan\/novo\/?$/, render: () => screen("Novo plano de segurança", <SafetyPlanEditorSkeleton />) },
  { match: /^\/safety-plan\//, render: () => screen("Editar plano de segurança", <SafetyPlanEditorSkeleton />) },
  { match: /^\/beneficio-empresa/, render: () => screen("Benefício da empresa", <CompanyBenefitBodySkeleton />) },
  { match: /^\/empresa/, render: () => screen("Portal da empresa", <CompanyPortalBodySkeleton />) },
  { match: /^\/sounds\/?$/, render: () => screen("Sons terapêuticos", <SoundsBodySkeleton />) },
  { match: /^\/sounds\/category\/[^/]+/, render: (pathname) => screen(soundGroupTitle("categories", pathname.split("/")[3]), <SoundListSkeleton />) },
  { match: /^\/sounds\/subcategory\/[^/]+/, render: (pathname) => screen(soundGroupTitle("subcategories", pathname.split("/")[3]), <SoundListSkeleton withDescription={false} />) },
  { match: /^\/sounds\/player\/playlist\//, render: () => screenWithoutNav("", <SoundPlayerSkeleton />) },
  { match: /^\/sounds\/player\/[^/]+/, render: (pathname) => screenWithoutNav(soundTitle(pathname.split("/")[3]), <SoundPlayerSkeleton />) },
  { match: /^\/sounds\/feedback/, render: () => <SoundFeedbackSkeleton /> },
  { match: /^\/sounds\//, render: () => screen("", <CardListSkeleton count={4} />) },
  { match: /^\/breathing/, render: () => screen("Respiração Guiada", <BreathingBodySkeleton />) },
  { match: /^\/comer-com-atencao/, render: () => screen("Comer com atenção", <MindfulEatingBodySkeleton />) },
  { match: /^\/questionarios\/?$/, render: () => screen("Questionários do mês", <><IntroLinesSkeleton lines={4} /><QuestionnairesBodySkeleton /></>) },
  { match: /^\/questionarios\/gad7\/?$/, render: () => screen(INSTRUMENTS.gad7.title, <QuestionnaireFormSkeleton />) },
  { match: /^\/questionarios\/phq9\/?$/, render: () => screen(INSTRUMENTS.phq9.title, <QuestionnaireFormSkeleton />) },
  { match: /^\/questionarios\//, render: () => screen("", <QuestionnaireFormSkeleton />) },
  { match: /^\/sos/, render: () => screenWithoutNav("Solicitar ajuda", <><IconCardSkeleton withButton /><CardListSkeleton count={2} /></>) },
  { match: /^\/account-settings/, render: () => screenWithoutNav("Alterar Dados da Conta", <><FormCardSkeleton fields={5} /><FormCardSkeleton fields={3} /><Skeleton className="h-72 w-full rounded-xl" /></>) },
  { match: /^\/paciente\/suporte/, render: () => screen("Suporte", <SupportBodySkeleton />) },
  { match: /^\/psicologo\/suporte/, render: () => screen("Suporte", <SupportBodySkeleton />, <PsychologistBottomNav />) },
  { match: /^\/achievements/, render: () => screen("Minhas conquistas", <AchievementsSkeleton />) },
  { match: /^\/subscription-plans/, render: () => screenWithoutNav("Planos de Assinatura", <SubscriptionPlansBodySkeleton />) },
  { match: /^\/subscription-(success|cancel)/, render: () => <SubscriptionResultSkeleton /> },
  { match: /^\/avulso\/sucesso/, render: () => <SubscriptionResultSkeleton /> },

  // Chamadas de vídeo.
  { match: /^\/(consultation-call|emergency-call|emergency\/call)/, render: () => <CallSkeleton /> },

  // Psicólogo.
  { match: /^\/psychologist-dashboard/, render: () => <PsychologistDashboardSkeleton /> },
  { match: /^\/psicologo\/consultas/, render: () => <PsychologistConsultationsSkeleton /> },
  { match: /^\/psychologist-profile/, render: () => <PsychologistProfileBodySkeleton /> },
  { match: /^\/psicologo\/crp/, render: () => <PsychologistCrpSkeleton /> },
  { match: /^\/psychologist-availability/, render: () => <PsychologistAvailabilitySkeleton /> },
  { match: /^\/psychologist-payments/, render: () => <PsychologistPaymentsSkeleton /> },
  { match: /^\/psychologist-notifications/, render: () => <PsychologistNotificationsSkeleton /> },
  { match: /^\/admin-notifications/, render: () => <AdminDashboardSkeleton><PsychologistNotificationsSkeleton /></AdminDashboardSkeleton> },

  // Admin.
  { match: /^\/admin-dashboard/, render: () => <AdminDashboardSkeleton /> },
];

/** Se o endereço tem skeleton próprio (usado no teste de cobertura das rotas). */
export const hasRouteSkeleton = (pathname: string): boolean => skeletonRoutes.some((route) => route.match.test(pathname));

export const routeSkeletonFor = (pathname: string): ReactNode =>
  (skeletonRoutes.find((route) => route.match.test(pathname))?.render ?? (() => <PublicPageSkeleton />))(pathname);
