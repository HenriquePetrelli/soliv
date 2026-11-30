import { useState } from "react";
import { LogOut, MonitorSmartphone } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/contexts/AuthContext";
import { SettingsRow } from "@/components/settings/SettingsList";

/**
 * "Sair da conta" (só este aparelho) e "Sair de todos os aparelhos" (perdeu o
 * celular, entrou num computador de outra pessoa), igual nos perfis do
 * paciente, do psicólogo e do admin.
 */
export const SignOutRows = ({ onBeforeSignOut }: { onBeforeSignOut?: () => void }) => {
  const { signOut } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <>
      <Card className="overflow-hidden border-border/60 divide-y divide-border/60">
        <SettingsRow
          icon={<MonitorSmartphone />}
          title="Sair de todos os aparelhos"
          description="Encerrar a sessão em todos os lugares onde você entrou"
          onClick={() => setConfirmOpen(true)}
          tone="destructive"
        />
        <SettingsRow
          icon={<LogOut />}
          title="Sair da conta"
          description="Encerrar a sessão neste aparelho"
          onClick={() => {
            onBeforeSignOut?.();
            void signOut();
          }}
          tone="destructive"
        />
      </Card>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sair de todos os aparelhos?</AlertDialogTitle>
            <AlertDialogDescription>
              Você vai sair da conta neste aparelho e em todos os outros onde entrou (celular, computador, navegador).
              Para usar de novo, é preciso entrar com e-mail e senha em cada um.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                onBeforeSignOut?.();
                void signOut({ everywhere: true });
              }}
            >
              Sair de todos
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
