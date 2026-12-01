import HomeAllowanceLine from '@/components/home/HomeAllowanceLine';

/** "Bom dia" até meio-dia, "Boa tarde" até as 18h, depois "Boa noite". */
const greetingFor = (hour: number) => (hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite');

/** "segunda-feira, 1 de dezembro" */
const longDate = (date: Date) => {
  const text = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Topo da home: cumprimento pelo nome, a data e o que o plano ainda oferece. */
const HomeGreeting = ({ firstName }: { firstName: string | null }) => {
  const now = new Date();
  return (
    <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted-foreground">{longDate(now)}</p>
        <h1 className="mt-0.5 truncate text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {greetingFor(now.getHours())}
          {firstName ? `, ${firstName}` : ''}
        </h1>
      </div>
      <HomeAllowanceLine />
    </header>
  );
};

export default HomeGreeting;
