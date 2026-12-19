export function SearchForm({ defaultValue = "", size = "sm" }: { defaultValue?: string; size?: "sm" | "lg" }) {
  const big = size === "lg";
  return (
    <form action="/buscar" method="get" role="search" className="flex w-full gap-2">
      <label htmlFor={big ? "q-main" : "q-header"} className="sr-only">
        Buscar en las normas
      </label>
      <input
        id={big ? "q-main" : "q-header"}
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder={big ? 'Palabras, "frase exacta", cpp 266, ley 19.293…' : "Buscar…"}
        className={[
          "min-w-0 flex-1 rounded border bg-surface text-ink placeholder:text-ink-muted font-mono",
          "transition-all",
          big
            ? "search-hero px-5 py-4 text-base"
            : "border-line px-3 py-1.5 text-sm focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(var(--accent-c),0.3),0_0_12px_rgba(var(--accent-c),0.15)]",
        ].join(" ")}
      />
      <button
        type="submit"
        className={[
          "rounded border border-accent font-mono font-semibold uppercase tracking-wider",
          "bg-accent-soft text-accent transition-all",
          "hover:bg-accent hover:text-paper hover:shadow-[0_0_12px_rgba(var(--accent-c),0.5)]",
          big ? "px-6 py-4 text-sm" : "px-3 py-1.5 text-xs",
        ].join(" ")}
      >
        {big ? "Buscar" : "›"}
      </button>
    </form>
  );
}
