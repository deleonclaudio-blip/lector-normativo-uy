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
        placeholder={big ? 'Palabras, "frase exacta", cpp 266 o ley 19.293' : "Buscar…"}
        className={[
          "min-w-0 flex-1 rounded border bg-surface text-ink placeholder:text-ink-muted font-mono",
          "border-line transition-all",
          "focus:outline-none focus:border-accent focus:shadow-[0_0_0_1px_rgba(0,255,65,0.3),0_0_12px_rgba(0,255,65,0.15)]",
          big ? "px-4 py-3 text-base" : "px-3 py-1.5 text-sm",
        ].join(" ")}
      />
      <button
        type="submit"
        className={[
          "rounded border border-accent font-mono font-semibold uppercase tracking-wider",
          "bg-accent-soft text-accent transition-all",
          "hover:bg-accent hover:text-paper hover:shadow-[0_0_12px_rgba(0,255,65,0.4)]",
          big ? "px-5 py-3 text-sm" : "px-3 py-1.5 text-xs",
        ].join(" ")}
      >
        {big ? "Buscar" : "›"}
      </button>
    </form>
  );
}
