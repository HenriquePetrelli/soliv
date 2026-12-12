import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { crpNoticeFor, fetchMyCrpState, type CrpNotice } from '@/lib/crpResubmit';

/**
 * Aviso do CRP no painel do psicólogo: suspenso, troca em análise ou prazo
 * do aviso de 7 dias. Some quando o CRP está conferido e nada está em análise.
 */
const CrpNoticeBanner = () => {
  const navigate = useNavigate();
  const [notice, setNotice] = useState<CrpNotice>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchMyCrpState().then((state) => {
      if (!cancelled) setNotice(crpNoticeFor(state));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!notice) return null;
  const tone =
    notice.tone === 'danger'
      ? 'border-destructive/30 bg-destructive/10'
      : notice.tone === 'warning'
        ? 'border-warning/30 bg-warning/10'
        : 'border-primary/20 bg-primary/5';
  const Icon = notice.tone === 'info' ? Info : AlertTriangle;

  return (
    <div className={`flex flex-col gap-3 rounded-xl border p-4 text-sm sm:flex-row sm:items-center ${tone}`} role="status">
      <div className="flex flex-1 gap-2">
        <Icon className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="font-medium">{notice.title}</p>
          <p className="text-muted-foreground">{notice.body}</p>
        </div>
      </div>
      <Button size="sm" variant={notice.tone === 'danger' ? 'default' : 'outline'} onClick={() => navigate('/psicologo/crp')}>
        Ver meu CRP
      </Button>
    </div>
  );
};

export default CrpNoticeBanner;
