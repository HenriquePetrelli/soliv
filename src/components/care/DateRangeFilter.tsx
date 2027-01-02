import { useState } from 'react';
import { ptBR } from 'date-fns/locale';
import { CalendarRange, ChevronDown } from 'lucide-react';
import type { DateRange } from 'react-day-picker';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { rangeLabel } from '@/lib/careHistory';

/** Filtro por período: toque no primeiro dia e depois no último. */
const DateRangeFilter = ({ value, onChange }: { value?: DateRange; onChange: (range?: DateRange) => void }) => {
  const [open, setOpen] = useState(false);
  const label = rangeLabel(value);

  // Com um período já fechado, o próximo toque começa outro do zero.
  const handleSelect = (range: DateRange | undefined, day: Date) =>
    onChange(value?.from && value.to ? { from: day } : range);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label ? `Período: ${label}` : 'Filtrar por período'}
          className="flex h-9 w-full items-center gap-2 rounded-lg border border-input bg-background px-3 text-left text-sm focus:outline-none focus:ring-2 focus:ring-ring sm:w-60"
        >
          <CalendarRange className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="flex-1 truncate">{label ?? 'Filtrar por período'}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <p className="px-4 pt-3 text-sm text-muted-foreground" aria-live="polite">
          {value?.from && !value.to ? 'Agora escolha o último dia' : label ?? 'Escolha o primeiro dia'}
        </p>
        <Calendar
          mode="range"
          locale={ptBR}
          defaultMonth={value?.from}
          selected={value}
          onSelect={handleSelect}
          initialFocus
        />
        <div className="flex justify-between gap-2 border-t border-border p-3">
          <Button variant="ghost" size="sm" disabled={!value?.from} onClick={() => onChange(undefined)}>
            Limpar
          </Button>
          <Button size="sm" onClick={() => setOpen(false)}>
            Pronto
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default DateRangeFilter;
