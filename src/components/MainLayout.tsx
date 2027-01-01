import React, { useCallback, useState, useEffect, lazy, Suspense } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import LogoMark from '@/components/LogoMark';
import Wordmark from '@/components/Wordmark';
import { Button } from "@/components/ui/button";
import { NotificationButton } from "@/components/notifications/NotificationButton";
import BottomNavigation from "@/components/BottomNavigation";
import ConfirmationModal from "@/components/sos/ConfirmationModal";
import { DesktopSidebar } from "@/components/DesktopSidebar";
import { useAuth } from "@/contexts/AuthContext";
import { useIdentityVerification } from "@/contexts/IdentityVerificationContext";
import { supabase } from "@/integrations/supabase/client";
import { getPatientHomeRow } from "@/lib/patientHomeRow";
import RouteSkeleton from "@/components/skeletons/RouteSkeleton";
import { requestAchievementCheck } from '@/lib/achievementEvents';
import { onSosPrompt } from '@/lib/sosPrompt';

// Só o psicólogo usa (no /chat): fora do pacote do paciente.
const PsychologistLayout = lazy(() => import("@/components/psychologist/layout/PsychologistLayout"));

interface MainLayoutProps {
  children: React.ReactNode;
}

const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
  const location = useLocation();
  const isProfileRoute = location.pathname === '/profile';
  const navigate = useNavigate();
  const { user, userType } = useAuth();
  const isPatient = userType === 'patient';
  const [showSOSModal, setShowSOSModal] = useState(false);
  const [moodEnabled, setMoodEnabled] = useState(true);
  const { requireVerified } = useIdentityVerification();
  // SOS sem identidade confirmada: abre a modal de identidade no lugar da confirmação.
  const openSos = useCallback(() => {
    if (!requireVerified('sos')) return;
    setShowSOSModal(true);
  }, [requireVerified]);

  // O saldo de SOS da Home abre a mesma confirmação.
  useEffect(() => (isPatient ? onSosPrompt(openSos) : undefined), [isPatient, openSos]);

  useEffect(() => {
    let cancelled = false;
    const loadMoodEnabled = async () => {
      if (!user?.id || !isPatient) return;
      // Mesma consulta da tela inicial, já pedida no login (patientHomeRow).
      const { data } = await getPatientHomeRow(user.id);
      if (!cancelled) setMoodEnabled(data?.daily_mood_enabled !== false);
    };
    loadMoodEnabled();

    const handleMoodToggleChange = (event: CustomEvent) => {
      setMoodEnabled(event.detail.enabled);
    };
    window.addEventListener('moodToggleChanged', handleMoodToggleChange as EventListener);
    return () => {
      cancelled = true;
      window.removeEventListener('moodToggleChanged', handleMoodToggleChange as EventListener);
    };
  }, [user?.id, isPatient]);

  // "Dias seguidos": conta o dia sempre que o paciente abre o app, não só em Meu progresso.
  useEffect(() => {
    if (!user?.id || !isPatient) return;
    // A consulta do Supabase só é enviada quando alguém espera por ela (.then).
    void supabase.rpc('update_patient_streak', { p_patient_id: user.id }).then(() => requestAchievementCheck());
  }, [user?.id, isPatient]);

  const handleSOSConfirm = () => {
    setShowSOSModal(false);
    navigate('/sos');
  };

  const firstName = user?.user_metadata?.full_name?.split(' ')[0] || 'Usuário';

  const getPageTitle = () => {
    switch (location.pathname) {
      case '/home':
        return `Olá, ${firstName}!`;
      case '/chat':
        return 'Chat';
      case '/profile':
        return 'Perfil';
      case '/appointments':
        return 'Consultas';
      default:
        return 'Veliv';
    }
  };

  // O Chat é das duas contas: o psicólogo vê o layout dele, nunca a barra do
  // paciente (com o SOS do paciente). Enquanto o tipo de conta não chegou, não
  // mostra barra nenhuma, para não piscar a errada.
  if (userType === 'psychologist') {
    return (
      <Suspense fallback={<RouteSkeleton />}>
        <PsychologistLayout>{children}</PsychologistLayout>
      </Suspense>
    );
  }
  if (user && userType === 'unknown' && location.pathname === '/chat') {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen">
      <div className="min-h-screen">
        <DesktopSidebar onSOSClick={openSos} />
        
        <div className="md:pl-64">
          {/* Mobile/Tablet Header */}
          <header className="md:hidden fixed top-0 left-0 right-0 z-50 bg-card/95 backdrop-blur-md shadow-sm border-b border-border">
            <div className="container mx-auto px-4 h-16 flex items-center justify-between">
              
              {/* PERFIL À ESQUERDA (mesmo comportamento do sino: cheio na tela de perfil) */}
              <button
                type="button"
                onClick={() => navigate('/profile')}
                aria-label="Perfil"
                aria-current={isProfileRoute ? 'page' : undefined}
                className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold transition-colors ${
                  isProfileRoute
                    ? 'bg-primary text-primary-foreground hover:bg-primary-hover'
                    : 'bg-primary/10 text-primary hover:bg-primary/20'
                }`}
              >
                {firstName.charAt(0).toUpperCase()}
              </button>
              
              {/* LOGO CENTRALIZADA - Tablet/Mobile (só a logo, sem o nome "veliv") */}
              <div className="absolute left-1/2 -translate-x-1/2">
                <LogoMark alt="Veliv" className="h-12" />
              </div>
              
              {/* NOTIFICAÇÕES À DIREITA */}
              <NotificationButton />
            </div>
          </header>

          {/* Desktop Header */}
          {/* Fixo no topo ao rolar, como no celular. */}
          <header className="hidden md:block md:sticky md:top-0 md:z-40 bg-card/95 backdrop-blur-md border-b border-border px-6">
            <div className="max-w-6xl mx-auto flex items-center justify-between relative h-16">
              {/* SPACER ESQUERDO */}
              <div className="flex items-center gap-3 opacity-0 pointer-events-none select-none">
                <LogoMark className="h-8" />
                <Wordmark className="h-[34px]" />
              </div>

              {/* LOGO CENTRALIZADA - Desktop (o nome "veliv" fica na nav lateral) */}
              <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2">
                <LogoMark alt="Veliv" className="h-12" />
              </div>
              
              <div className="flex items-center gap-4">
                <NotificationButton />
              </div>
            </div>
          </header>

          {/* Main Content */}
          <main className="pt-16 md:pt-0 pb-24 md:pb-10">
            <div className="w-full px-4 sm:px-6 py-4 md:page-gutter md:py-6">
              {children}
            </div>
          </main>
        </div>

        {/* Bottom Navigation - Only on Mobile/Tablet */}
        <div className="md:hidden">
          <BottomNavigation onSOSClick={openSos} />
        </div>

        {/* SOS Modal */}
        <ConfirmationModal
          open={showSOSModal}
          onOpenChange={setShowSOSModal}
          onConfirm={handleSOSConfirm}
        />
      </div>
    </div>
  );
};

export default MainLayout;