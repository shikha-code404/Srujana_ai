export default function DecisionBand({
  label,
  title,
  description,
  metrics,
  action,
  onClick,
}: {
  label: string;
  title: string;
  description: string;
  metrics: [string, React.ReactNode][];
  action: string;
  onClick: () => void;
}) {
  return (
    <section
      aria-label={label}
      className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-pine px-5 py-5 text-paper sm:px-7"
    >
      <div className="min-w-0 flex-auto">
        <p className="text-xs font-semibold tracking-widest uppercase text-[#efd19b]">{label}</p>
        <h2 className="mt-1 font-serif text-3xl font-normal text-paper">{title}</h2>
        <p className="mt-1 text-sm text-paper/85">{description}</p>
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        {metrics.map(([name, value]) => (
          <div key={name} className="flex flex-col-reverse">
            <dt className="text-xs text-paper/80">{name}</dt>
            <dd className="font-serif text-3xl tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        className="min-h-11 rounded-full bg-paper px-5 text-sm font-semibold text-pine hover:bg-limestone"
        onClick={onClick}
      >
        {action} →
      </button>
    </section>
  );
}
