import { useState } from 'react';
import { Loader2, TimerReset } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { SOS_EXTENSION_NOTICE } from '@/lib/sosExtension';

/**
 * Prolongar o SOS por mais 5 minutos (só psicólogo). Pede confirmação com o
 * aviso de que o tempo extra não é pago nem descontado; o banco confere quem
 * pede e se ainda está nos últimos 5 minutos (`sos_extend_time`).
 */
const SosExtendTimeButton = ({
  requestId,
  onExtended,
  className,
  tone = 'default',
}: {
  requestId: string;
  /** Depois de prolongar (ou se o banco disser que já foi prolongado). */
  onExtended: () => void;
  className?: string;
  /** "dark": sobre o vídeo. */
  tone?: 'default' | 'dark';
}) => {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      const { error } = await supabase.rpc('sos_extend_time', { p_request_id: requestId });
      if (error) {
        if (/já foi prolongado/i.test(error.message)) onExtended();
        toast({ title: 'Não foi possível prolongar', description: error.message, variant: 'destructive' });
        return;
      }
      onExtended();
      toast({ title: 'Atendimento prolongado', description: 'Vocês têm mais 5 minutos.' });
    } finally {
      setBusy(false);
      setOpen(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={tone === 'dark' ? 'secondary' : 'outline'}
        className={cn(tone === 'dark' && 'h-7 rounded-full bg-white/90 px-3 text-zinc-900 hover:bg-white', className)}
        onClick={() => setOpen(true)}
        disabled={busy}
        data-testid="sos-extend-button"
      >
        <TimerReset className="mr-1 h-4 w-4" aria-hidden="true" />
        +5 min
      </Button>
      <AlertDialog open={open} onOpenChange={(v) => !busy && setOpen(v)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Prolongar o atendimento por mais 5 minutos?</AlertDialogTitle>
            <AlertDialogDescription>
              {SOS_EXTENSION_NOTICE} O tempo extra é somado para você e para o paciente, e só pode ser dado uma vez.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void confirm();
              }}
            >
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Confirmar mais 5 minutos
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default SosExtendTimeButton;
