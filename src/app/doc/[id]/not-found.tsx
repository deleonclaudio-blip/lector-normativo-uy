import Link from "next/link";

export default function DocumentNotFound() {
  return (
    <div className="mx-auto max-w-reading space-y-3">
      <h1 className="font-serif text-2xl font-semibold">No encontré ese documento</h1>
      <p className="text-ink-muted">Puede que se haya borrado, que se haya importado con otro identificador o que todavía no esté cargado.</p>
      <Link href="/" className="text-accent underline">
        Volver al inicio
      </Link>
    </div>
  );
}
