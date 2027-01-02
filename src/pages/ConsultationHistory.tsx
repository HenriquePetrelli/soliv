import { useLocation } from "react-router-dom";
import PageHeader from "@/components/PageHeader";
import PatientBottomNav from "@/components/PatientBottomNav";
import { AppointmentHistory } from "@/components/appointments/AppointmentHistory";

/** Histórico de consultas do paciente, dentro de Meu progresso. */
const ConsultationHistory = () => {
  const location = useLocation();
  // Quem chegou pelo botão de Consultas volta para Consultas.
  const fromAppointments = (location.state as { from?: string } | null)?.from === "/appointments";

  return (
    <div className="has-tabs">
      <div className="screen">
        <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm">
          <PageHeader title="Histórico de consultas" backTo={fromAppointments ? "/appointments" : "/statistics"} />
        </div>

        <main className="w-full space-y-4 p-4 md:page-gutter">
          <AppointmentHistory />
        </main>
      </div>
      <PatientBottomNav />
    </div>
  );
};

export default ConsultationHistory;
