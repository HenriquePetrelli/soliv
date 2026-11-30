import { useEffect, useState } from 'react';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { findCity } from '@/lib/placeMatch';

interface StateCityFieldsProps {
  state: string;
  city: string;
  onChange: (value: { state: string; city: string }) => void;
  disabled?: boolean;
  /** Marca os campos vazios em vermelho. */
  showErrors?: boolean;
}

type StateRow = { abbreviation: string; name: string };

/**
 * Estado e cidade nas telas de dados da conta (paciente e psicólogo): mesmas
 * listas do cadastro (tabelas brazilian_states e brazilian_cities). O estado é
 * guardado pela sigla e a cidade pelo nome.
 */
export default function StateCityFields({ state, city, onChange, disabled, showErrors }: StateCityFieldsProps) {
  const [states, setStates] = useState<StateRow[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [loadingCities, setLoadingCities] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('brazilian_states')
      .select('abbreviation, name')
      .order('name')
      .then(({ data }) => {
        if (!cancelled) setStates(data || []);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!state) {
      setCities([]);
      return;
    }
    let cancelled = false;
    setLoadingCities(true);
    supabase
      .from('brazilian_cities')
      .select('name')
      .eq('state', state)
      .order('name')
      .then(({ data }) => {
        if (cancelled) return;
        const list = data || [];
        setCities(list.map((row) => row.name));
        setLoadingCities(false);
        // Cidade gravada com outra grafia (acento, maiúsculas): usa a da lista.
        const match = findCity(list, city);
        if (city && match && match !== city) onChange({ state, city: match });
      });
    return () => {
      cancelled = true;
    };
    // Só recarrega quando o estado muda; a cidade é conferida ao chegar a lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Cidade antiga que não está na lista continua aparecendo como opção.
  const cityOptions = city && !cities.includes(city) ? [city, ...cities] : cities;

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="account-state">Estado</Label>
        <Select value={state} onValueChange={(value) => onChange({ state: value, city: '' })} disabled={disabled}>
          <SelectTrigger id="account-state" aria-label="Estado" className={showErrors && !state ? 'border-destructive' : ''}>
            <SelectValue placeholder="Selecione o estado" />
          </SelectTrigger>
          <SelectContent>
            {states.map((row) => (
              <SelectItem key={row.abbreviation} value={row.abbreviation}>
                {row.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="account-city">Cidade</Label>
        <Select value={city} onValueChange={(value) => onChange({ state, city: value })} disabled={disabled || !state || loadingCities}>
          <SelectTrigger id="account-city" aria-label="Cidade" className={showErrors && !city ? 'border-destructive' : ''}>
            <SelectValue placeholder={!state ? 'Primeiro selecione o estado' : loadingCities ? 'Carregando cidades...' : 'Selecione a cidade'} />
          </SelectTrigger>
          <SelectContent>
            {cityOptions.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  );
}
