import { MARK_END, MARK_START } from "@/lib/search";

/** Pinta el fragmento con los términos resaltados sin usar HTML crudo. */
export function Snippet({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let marked = false;
  let buf = "";
  let i = 0;
  const flush = () => {
    if (!buf) return;
    out.push(marked ? <mark key={i++} className="rounded-sm bg-mark px-0.5 font-semibold" style={{ color: "var(--color-accent)" }}>{buf}</mark> : buf);
    buf = "";
  };
  for (const ch of text ?? "") {
    if (ch === MARK_START || ch === MARK_END) {
      flush();
      marked = ch === MARK_START;
    } else buf += ch;
  }
  flush();
  return <>{out}</>;
}
