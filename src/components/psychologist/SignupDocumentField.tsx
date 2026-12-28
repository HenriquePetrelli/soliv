import { FileCheck2, Upload } from 'lucide-react';
import { PsychologistService } from '@/services/psychologist.service';

interface SignupDocumentFieldProps {
  id: string;
  label: string;
  file: File | null;
  error: string | null;
  /** Arquivo válido (error = null) ou recusado (file = null, com o motivo). */
  onChange: (file: File | null, error: string | null) => void;
}

/** Campo de anexo do cadastro do psicólogo (PDF, JPG ou PNG de até 5 MB). */
const SignupDocumentField = ({ id, label, file, error, onChange }: SignupDocumentFieldProps) => {
  const ok = Boolean(file) && !error;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    if (!chosen) return;
    const validation = PsychologistService.validateFile(chosen);
    if (!validation.valid) {
      e.target.value = '';
      onChange(null, validation.error || 'Arquivo inválido');
      return;
    }
    onChange(chosen, null);
  };

  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className={`flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed bg-card p-4 transition-colors hover:border-primary/60 hover:bg-accent/30 focus-within:ring-2 focus-within:ring-ring sm:p-5 ${
          error ? 'border-destructive' : file ? 'border-success/50' : 'border-border'
        }`}
      >
        <span
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${
            ok ? 'bg-success/10 text-success' : 'bg-accent text-primary'
          }`}
        >
          {ok ? <FileCheck2 className="h-6 w-6" aria-hidden="true" /> : <Upload className="h-6 w-6" aria-hidden="true" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-foreground">{label} *</span>
          <span className="block truncate text-sm text-muted-foreground">
            {file ? `${file.name} · toque para trocar` : 'Toque para escolher o arquivo'}
          </span>
        </span>
        <input
          id={id}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          onChange={handleChange}
          aria-required="true"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className="sr-only"
        />
      </label>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
};

export default SignupDocumentField;
