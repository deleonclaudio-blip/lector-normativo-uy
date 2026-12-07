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
        className={`min-w-0 flex-1 rounded border border-line bg-surface px-3 text-ink placeholder:text-ink-muted ${big ? "py-3 text-lg" : "py-1.5"}`}
      />
      <button
        type="submit"
        className={`rounded bg-accent font-medium text-surface hover:opacity-90 ${big ? "px-5 text-lg" : "px-3"}`}
      >
        Buscar
      </button>
    </form>
  );
}
