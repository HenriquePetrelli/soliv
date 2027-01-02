import { useState } from "react";
import { useLocation } from "react-router-dom";
import PageHeader from "@/components/PageHeader";
import PatientBottomNav from "@/components/PatientBottomNav";
import { AppointmentHistory } from "@/components/appointments/AppointmentHistory";
import { SosHistoryPanel } from "@/components/sos/SosHistoryPanel";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

type Kind = "appointment" | "sos";

const KINDS: { key: Kind; label: string }[] = [
  { key: "appointment", label: "Consultas agendadas" },
  { key: "sos", label: "SOS" },
];

/** Histórico de atendimentos do paciente (agendados ou SOS), dentro de Meu progresso. */
const ConsultationHistory = () => {
  const location = useLocation();
  const { user } = useAuth();
  const [kind, setKind] = useState<Kind>("appointment");
  // Quem chegou pelo botão de Consultas volta para Consultas.
  const fromAppointments = (location.state as { from?: string } | null)?.from === "/appointments";

  return (
    <div className="has-tabs">
      <div className="screen">
        <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm">
          <PageHeader title="Histórico de consultas" backTo={fromAppointments ? "/appointments" : "/statistics"} />
        </div>

        <main className="w-full space-y-4 p-4 md:page-gutter">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de atendimento">
            {KINDS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={kind === key}
                onClick={() => setKind(key)}
                className={cn(
                  "min-h-11 rounded-full border px-3 text-sm transition-colors",
                  kind === key
                    ? "border-primary bg-primary/10 font-medium text-primary"
                    : "border-border bg-card text-foreground hover:bg-muted/50",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {kind === "sos" ? (
            <SosHistoryPanel patientId={user?.id ?? null} title="Minhas solicitações SOS" />
          ) : (
            <AppointmentHistory />
          )}
        </main>
      </div>
      <PatientBottomNav />
    </div>
  );
};

export default ConsultationHistory;
