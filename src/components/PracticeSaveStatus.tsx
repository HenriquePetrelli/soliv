import { AlertCircle, WifiOff } from 'lucide-react';
import type { RecordResult } from '@/lib/practiceSync';

/** Diz, na tela de conclusão, quando o tempo não foi registrado na hora. */
const PracticeSaveStatus = ({ status }: { status: RecordResult | null }) => {
  if (status === 'queued') {
    return (
      <p role="status" className="flex items-start gap-2 rounded-xl border border-border bg-muted/50 px-3 py-2 text-left text-xs text-muted-foreground">
        <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        Sem internet: o tempo desta prática ficou guardado neste aparelho e será registrado quando a conexão voltar.
      </p>
    );
  }
  if (status === 'failed') {
    return (
      <p role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-left text-xs text-destructive">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        Não conseguimos registrar o tempo desta prática.
      </p>
    );
  }
  return null;
};

export default PracticeSaveStatus;
