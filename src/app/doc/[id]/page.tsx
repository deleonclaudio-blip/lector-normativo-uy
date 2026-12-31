import { textoTipo } from "@/lib/judgmentType";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { CiteButton } from "@/components/CiteButton";
import { DocFind } from "@/components/DocFind";
import { FontSize } from "@/components/FontSize";
import { JudgmentDelete } from "@/components/JudgmentDelete";
import { LinksPanel } from "@/components/LinksPanel";
import { CitationsPanel } from "@/components/CitationsPanel";
import { CitedText } from "@/components/CitedText";
import { CaseHistory } from "@/components/CaseHistory";
import { ReadingTracker } from "@/components/ReadingTracker";
import { caseHistory, previousInstance, sameIueCandidates } from "@/lib/history";
import { citationProposals, type CitationSpan } from "@/lib/citations";
import { cachedNormCitationSpans, ensureCitationIndex, incomingTextRefs } from "@/lib/normCitations";
import { citeCountsForNorm } from "@/lib/judgmentCitations";
import { IMPO_CHANGES, IMPO_LICENSE_NAME, IMPO_LICENSE_URL } from "@/lib/impoLicense";
import { FavoriteButton } from "@/components/FavoriteButton";
import { Highlighted } from "@/components/Highlighted";
import { NoteEditor } from "@/components/NoteEditor";
import { NoteItem } from "@/components/NoteItem";
import { NoteLineView, SourceNotes } from "@/components/SourceNotes";
import { noteLines, vigencia } from "@/lib/vigencia";
import { guessCpp, headerDateMismatch } from "@/lib/judgmentText";
import { staleDays } from "@/lib/stale";
import { ArticleFilter } from "@/components/ArticleFilter";
import { CollapseDerogated } from "@/components/CollapseDerogated";
import { CopyLink } from "@/components/CopyLink";
import { CrossRefText } from "@/components/CrossRefText";
import { SectionHistory } from "@/components/SectionHistory";
import { UpdateButton } from "@/components/UpdateButton";
import { listDocumentHistory, type SectionSnapshot } from "@/lib/sectionHistory";
import { articleAnchor } from "@/lib/crossRefs";
import { DocToc, type TocHeading } from "@/components/DocToc";
import { NotesSidebar, type NoteSummary } from "@/components/NotesSidebar";
import { ArticleKeyNav } from "@/components/ArticleKeyNav";

import { favoritesForDocument, notesForDocument } from "@/lib/annotations";
import { getDocument, type DocumentWithSections } from "@/lib/documents";
import { formatCivilDate, formatInstant } from "@/lib/format";
import { countHits, termsOf } from "@/lib/highlight";
import { loadedDocumentPaths } from "@/lib/impoLinks";
import { LEVEL_LABEL, docLabel } from "@/lib/labels";
import { Suspense } from "react";
import { anchorFor } from "@/lib/search";
import type { CiteJudgment } from "@/lib/cite";
import { getJudgment, judgmentLabel } from "@/lib/judgments";
import { incomingImpoRefs, manualLinksForDocument, type ImpoRef, type LinkEnd, type ManualLinkView } from "@/lib/links";

export const dynamic = "force-dynamic";

const CPP_NAME = { "2017": "CPP de 2017 (Ley 19.293)", "1980": "CPP de 1980 (Decreto-Ley 15.032)" } as const;

export async function generateMetadata({ params }: PageProps<"/doc/[id]">): Promise<Metadata> {
  const { id } = await params;
  const data = getDocument(getDb(), id);
  return { title: data ? (data.doc.shortTitle ?? data.doc.title) : "Documento no encontrado" };
}

function headingClass(level: string) {
  switch (level) {
    case "parte":
    case "libro":
      return "mt-10 pl-3 border-l-2 border-accent font-mono text-base font-bold uppercase tracking-widest text-ink";
    case "titulo":
      return "mt-8 pl-3 border-l border-accent/40 font-mono text-sm font-bold uppercase tracking-widest text-ink";
    case "capitulo":
      return "mt-6 font-mono text-xs font-semibold uppercase tracking-widest text-ink-muted";
    default:
      return "mt-5 font-mono text-xs font-semibold uppercase tracking-widest text-ink-muted";
  }
}

type Section = DocumentWithSections["sections"][number];
type Note = ReturnType<typeof notesForDocument>[number];
type Doc = DocumentWithSections["doc"];



export default async function DocumentPage({ params, searchParams }: PageProps<"/doc/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const query = typeof sp.q === "string" ? sp.q.trim() : "";
  const db = getDb();
  const data = getDocument(db, id);
  if (!data) notFound();
  const { doc, sections } = data;

  const terms = termsOf(query);
  const notesBySection = new Map<string, Note[]>();
  for (const n of notesForDocument(db, id)) {
    const k = n.sectionId ?? "";
    notesBySection.set(k, [...(notesBySection.get(k) ?? []), n]);
  }
  const favs = new Set(favoritesForDocument(db, id).map((f) => f.sectionId ?? ""));
  const loaded = loadedDocumentPaths(db);
  const articles = sections.filter((s) => s.level === "articulo");
  const articleCount = articles.length;
  const vigStats = { vigente: 0, parcial: 0, derogado: 0 };
  for (const s of articles) {
    const v = vigencia(s.text, s.sourceNotes, s.sourceNoteLinks);
    vigStats[v.status]++;
  }
  const historyBySectionId = listDocumentHistory(db, id);
  // number (lowercase) → anchor id, for cross-reference links
  const articleAnchors = new Map<string, string>(
    articles.map((s) => [
      (s.number ?? "").toLowerCase(),
      anchorFor(s.key),
    ]),
  );
  const hits = terms.length
    ? sections.reduce((n, s) => n + countHits(s.heading, terms) + countHits(s.text, terms), 0)
    : 0;
  const docNotes = notesBySection.get("") ?? [];
  const judgment = doc.kind === "sentencia" ? getJudgment(db, id) : null;
  const headerDate = judgment ? headerDateMismatch(sections.find((s) => s.key === "sentencia")?.text, judgment.decidedAt) : null;
  const impoRefs = incomingImpoRefs(db, id);
  // en una norma, las citas del texto se muestran como enlaces y alimentan «Citado en el texto de»
  if (!judgment) ensureCitationIndex(db);
  const normSpans = judgment ? null : cachedNormCitationSpans(db, id, sections);
  const textRefs = judgment ? null : incomingTextRefs(db, id);
  // cuántas sentencias citan cada artículo (citas detectadas en su texto)
  const judgmentCites = judgment ? null : citeCountsForNorm(db, id);
  const linksBySection = new Map<string, ManualLinkView[]>();
  for (const l of manualLinksForDocument(db, id)) {
    const k = l.localSectionId ?? "";
    linksBySection.set(k, [...(linksBySection.get(k) ?? []), l]);
  }

  const sectionById = new Map(sections.map((s) => [s.id, s]));
  const notesSummary: NoteSummary[] = [];
  for (const [sId, sNotes] of notesBySection.entries()) {
    const sec = sId ? sectionById.get(sId) : null;
    const sectionLabel = !sId
      ? "Norma en general"
      : sec
        ? sec.level === "articulo"
          ? `Art. ${sec.number ?? ""}`.trim()
          : sec.heading ?? "Sección"
        : "?";
    const anchor = sId && sec ? anchorFor(sec.key) : null;
    for (const n of sNotes) {
      notesSummary.push({ id: n.id, kind: n.kind, body: n.body, sectionId: sId || null, sectionLabel, anchor });
    }
  }

  const tocHeadings: TocHeading[] = judgment
    ? []
    : sections
        .filter((s) => !["articulo", "disposicion"].includes(s.level) && s.sourceState !== "missing_in_source")
        .map((s) => ({ anchor: anchorFor(s.key), level: s.level, number: s.number, heading: s.heading }));
  // en una sentencia, las citas a normas se detectan al vuelo sobre su único bloque de texto
  const judgmentText = judgment ? (sections.find((s) => s.level === "disposicion")?.text ?? "") : "";
  const cited = judgment ? citationProposals(db, id, judgmentText) : null;
  // sin código indicado y con citas al «CPP» a secas: se avisa, con la sugerencia si la hay
  const citesBareCpp = Boolean(judgment && !judgment.cpp && cited?.proposals.some((p) => /^CPP(,|$)/.test(p.label)));
  const cppGuess = citesBareCpp ? guessCpp(judgmentText, judgment?.iue ?? undefined) : null;
  const pendingCites = cited?.proposals.filter((p) => p.status === "propuesta").length ?? 0;
  const history = judgment ? caseHistory(db, id) : [];
  const previousId = judgment ? previousInstance(db, id) : null;
  const previousLabel = previousId ? instanceLabel(db, previousId) : null;

  return (
    <div className="mx-auto max-w-reading">
      <DocToc headings={tocHeadings} />
      <NotesSidebar notes={notesSummary} />
      <ArticleKeyNav />
      <header className="space-y-4 pb-6 border-b border-line">
        {/* Breadcrumb tipo HUD */}
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs opacity-40" style={{ color: "var(--color-accent)" }}>//</span>
          {doc.shortTitle && (
            <span className="font-mono text-xs font-bold uppercase tracking-widest" style={{ color: "var(--color-accent)" }}>
              {doc.shortTitle}
            </span>
          )}
          <span className="font-mono text-xs text-ink-muted uppercase tracking-wider">
            {judgment ? "sentencia" : "norma"}
          </span>
        </div>

        <h1 className="font-serif text-2xl font-semibold leading-tight text-ink">
          {doc.title}
          <FavoriteButton documentId={doc.id} sectionId={null} active={favs.has("")} what={judgment ? "la sentencia" : "la norma"} />
        </h1>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <CiteButton documentId={doc.id} sectionId={null} />
          {judgment ? (
            <>
              <Link href={`/sentencias/nueva?id=${doc.id}`} className="font-mono text-xs text-accent underline hover:no-underline">
                Editar datos
              </Link>
              <JudgmentDelete documentId={doc.id} />
            </>
          ) : (
            <details className="relative">
              <summary className="cursor-pointer list-none font-mono text-xs text-ink-muted transition-colors hover:text-accent [&::-webkit-details-marker]:hidden">
                Más acciones ▾
              </summary>
              <ul className="absolute left-0 z-20 mt-2 min-w-48 space-y-1 rounded border border-line bg-surface p-2 font-mono text-xs shadow-lg">
                {[
                  ["indice", "Índice"],
                  ["imprimir", "Imprimir"],
                  ["exportar", "Exportar .txt"],
                  ["exportar-notas", "Exportar notas"],
                  ["cambios", "Ver cambios"],
                ].map(([href, label]) => (
                  <li key={href}>
                    <Link href={`/doc/${doc.id}/${href}`} className="block rounded px-2 py-1.5 text-ink hover:bg-paper hover:text-accent">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        {!judgment && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-sm text-ink-muted">
            {doc.number && <span className="text-ink">N.º {doc.number}{doc.year ? ` (${doc.year})` : ""}</span>}
            {doc.promulgatedAt && <span>Promulgación: {formatCivilDate(doc.promulgatedAt)}</span>}
            {doc.publishedAt && <span>Publicación: {formatCivilDate(doc.publishedAt)}</span>}
            <span>{articleCount} artículos</span>
            {(vigStats.derogado > 0 || vigStats.parcial > 0) && (
              <span className="flex flex-wrap gap-1.5">
                <span className="rounded border border-line px-1.5 py-0.5 text-xs" style={{ color: "var(--color-accent)" }}>{vigStats.vigente} vigentes</span>
                {vigStats.parcial > 0 && (
                  <span className="rounded border px-1.5 py-0.5 text-xs" style={{ color: "var(--color-vig-parcial-text)", borderColor: "var(--color-vig-parcial-border)" }}>{vigStats.parcial} con cambios</span>
                )}
                {vigStats.derogado > 0 && (
                  <span className="rounded border px-1.5 py-0.5 text-xs" style={{ color: "var(--color-vig-derogado-text)", borderColor: "var(--color-vig-derogado-border)" }}>{vigStats.derogado} derogados</span>
                )}
              </span>
            )}
          </p>
        )}
        {judgment && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded border border-line bg-surface px-4 py-3">
          {judgment && (
            <>
              <dt className="font-mono text-xs uppercase tracking-wide text-ink-muted">Sede</dt>
              <dd className="font-mono text-xs text-ink">{judgment.court}</dd>
              <dt className="font-mono text-xs uppercase tracking-wide text-ink-muted">Tipo</dt>
              <dd className="font-mono text-xs text-ink">{judgment.judgmentType ? "Sentencia " : ""}{textoTipo(judgment.judgmentType, judgment.judgmentTypeAuto)}</dd>
              {judgment.decidedAt && (
                <>
                  <dt className="font-mono text-xs uppercase tracking-wide text-ink-muted">Fecha</dt>
                  <dd className="font-mono text-xs text-ink">
                    {formatCivilDate(judgment.decidedAt)}
                    {headerDate && (
                      <span className="ml-2 text-ink-muted" title="La fecha cargada no coincide con la del encabezado del texto">
                        · el texto dice {formatCivilDate(headerDate)}: verificar en la fuente
                      </span>
                    )}
                  </dd>
                </>
              )}
              {judgment.iue && (
                <>
                  <dt className="font-mono text-xs uppercase tracking-wide text-ink-muted">IUE</dt>
                  <dd className="font-mono text-xs text-ink">{judgment.iue}</dd>
                </>
              )}
              {judgment.matter && (
                <>
                  <dt className="font-mono text-xs uppercase tracking-wide text-ink-muted">Materia</dt>
                  <dd className="font-mono text-xs text-ink">{judgment.matter}</dd>
                </>
              )}
              {judgment.judges && (
                <>
                  <dt className="font-mono text-xs uppercase tracking-wide text-ink-muted">Integración</dt>
                  <dd className="font-mono text-xs text-ink">{judgment.judges}</dd>
                </>
              )}
              {(judgment.cpp || citesBareCpp) && (
                <>
                  <dt className="font-mono text-xs uppercase tracking-wide text-ink-muted">CPP</dt>
                  <dd className="font-mono text-xs text-ink">
                    {judgment.cpp ? (
                      CPP_NAME[judgment.cpp]
                    ) : (
                      <span>
                        Sin indicar: «CPP» a secas se toma como el de 2017.{" "}
                        {cppGuess?.cpp === "1980" && (
                          <strong className="font-bold" style={{ color: "var(--color-accent)" }}>
                            Las pistas apuntan al CPP de 1980 ({cppGuess.why}).{" "}
                          </strong>
                        )}
                        <Link href={`/sentencias/nueva?id=${doc.id}`} className="text-accent underline">
                          Indicarlo
                        </Link>
                      </span>
                    )}
                  </dd>
                </>
              )}
            </>
          )}
          {doc.publishedAt && judgment && (
            <>
              <dt className="font-mono text-xs uppercase tracking-wide text-ink-muted">Publicación</dt>
              <dd className="font-mono text-xs text-ink">{formatCivilDate(doc.publishedAt)}</dd>
            </>
          )}
        </dl>
        )}

        {judgment?.summary && (
          <section aria-labelledby="resumen" className="rounded border border-line bg-surface px-4 py-3">
            <h2 id="resumen" className="font-mono text-xs uppercase tracking-widest text-ink-muted">Resumen</h2>
            <div className="mt-2 space-y-2 font-serif text-sm leading-relaxed text-ink">
              {judgment.summary.split(/\n+/).map((p, k) => (
                <p key={k}>{p}</p>
              ))}
            </div>
          </section>
        )}
        <SourceBox doc={doc} />
        {judgment ? (
          <nav aria-label="Accesos rápidos de la sentencia" className="flex flex-wrap gap-2 font-mono text-xs">
            <a href="#texto" className="rounded border border-line px-2.5 py-1.5 text-accent hover:bg-surface">↓ Texto</a>
            {cited && cited.proposals.length > 0 && (
              <a href="#citas-detectadas" className="rounded border border-line px-2.5 py-1.5 text-ink hover:bg-surface">
                Citas detectadas ({cited.proposals.length}
                {pendingCites > 0 && <span style={{ color: "var(--color-accent)" }}> · {pendingCites} por revisar</span>})
              </a>
            )}
            <a href="#historia-caso" className="rounded border border-line px-2.5 py-1.5 text-ink hover:bg-surface">Historia del caso ({history.length})</a>
            <a href="#herramientas" className="rounded border border-line px-2.5 py-1.5 text-ink hover:bg-surface">
              Notas y vínculos ({docNotes.length + (linksBySection.get("") ?? []).length})
            </a>
          </nav>
        ) : (
          <>
            {docNotes.length > 0 && (
              <section aria-label="Notas sobre la norma" className="space-y-2">
                {docNotes.map((n) => <NoteItem key={n.id} note={n} />)}
              </section>
            )}
            <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
              <NoteEditor documentId={doc.id} sectionId={null} label="+ Nota sobre toda la norma" />
              <LinksPanel documentId={doc.id} sectionId={null} impoRefs={[]} manual={linksBySection.get("") ?? []} />
            </div>
          </>
        )}
      </header>

      {/* antes del texto: así el aviso queda al alcance del teclado, aunque se vea abajo */}
      <Suspense>
        <ReadingTracker key={doc.id} documentId={doc.id} docLabel={docLabel(doc)} />
      </Suspense>
      <div className="sticky top-[3.6rem] z-[5] -mx-2 border-y border-line bg-paper/95 px-2 py-2 backdrop-blur-sm"
           style={{ borderColor: "rgba(var(--accent-c),0.1)" }}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
            <DocFind query={query} total={hits} />
          </div>
          <ArticleFilter />
          {!judgment && vigStats.derogado > 0 && <CollapseDerogated count={vigStats.derogado} />}
          <FontSize />
          <span className="hidden sm:flex items-center gap-1 font-mono text-[0.7rem] opacity-30 select-none" aria-hidden="true">
            <kbd className="rounded border border-line px-1">j</kbd>
            <kbd className="rounded border border-line px-1">k</kbd>
          </span>
        </div>
      </div>

      <div id="texto" className={`scroll-mt-28 ${judgment ? "pb-8" : "pb-16"}`}>
        {sections.map((s) =>
          s.level !== "articulo" && s.level !== "disposicion" && s.sourceState === "missing_in_source" ? null : s.level === "articulo" ||
            s.level === "disposicion" ? (
            <Article
              key={s.id}
              doc={doc}
              judgment={judgment}
              impoRefs={impoRefs.get(s.key) ?? []}
              textRefs={textRefs?.get(s.key) ?? []}
              links={linksBySection.get(s.id) ?? []}
              section={s}
              terms={terms}
              notes={notesBySection.get(s.id) ?? []}
              favorite={favs.has(s.id)}
              loaded={loaded}
              citationSpans={judgment ? (s.level === "disposicion" ? cited?.spans : undefined) : normSpans?.get(s.id)}
              history={historyBySectionId.get(s.id) ?? []}
              articleAnchors={articleAnchors}
              judgmentCites={s.level === "articulo" && s.number ? (judgmentCites?.get(s.number.toLowerCase().replace(/\s+/g, " ").trim()) ?? 0) : 0}
            />
          ) : (
            <h2 key={s.id} id={anchorFor(s.key)} className={headingClass(s.level)}>
              {LEVEL_LABEL[s.level] ? `${LEVEL_LABEL[s.level]} ${s.number ?? ""}`.trim() : null}
              {s.heading && (
                <span className="block text-[0.9em] font-normal">
                  <Highlighted text={s.heading} terms={terms} />
                </span>
              )}
            </h2>
          ),
        )}
      </div>
      {judgment && (
        <section id="herramientas" aria-label="Herramientas de la sentencia" className="scroll-mt-28 space-y-4 border-t border-line pt-6 pb-16">
          {cited && <div id="citas-detectadas" className="scroll-mt-28"><CitationsPanel documentId={doc.id} proposals={cited.proposals} /></div>}
          <CaseHistory
            documentId={doc.id}
            history={history}
            candidates={sameIueCandidates(db, id, history)}
            previousLabel={previousLabel}
            decidedAt={judgment.decidedAt}
            previousId={previousId}
          />
          <section aria-label="Notas sobre la sentencia" className="space-y-2">
            {docNotes.map((n) => <NoteItem key={n.id} note={n} />)}
            <NoteEditor documentId={doc.id} sectionId={null} label="+ Nota sobre la sentencia" />
          </section>
          <LinksPanel documentId={doc.id} sectionId={null} impoRefs={[]} manual={linksBySection.get("") ?? []} defaultOpen />
        </section>
      )}
    </div>
  );
}

/** Párrafos con su posición en el texto completo (para ubicar las citas detectadas). */
function instanceLabel(db: ReturnType<typeof getDb>, documentId: string) {
  const j = getJudgment(db, documentId);
  const d = db.$client.prepare("SELECT short_title AS shortTitle FROM documents WHERE id = ?").get(documentId) as { shortTitle: string | null } | undefined;
  return j && d ? judgmentLabel({ shortTitle: d.shortTitle, decidedAt: j.decidedAt, iue: j.iue }) : null;
}

function paragraphs(text: string) {
  let offset = 0;
  return text.split("\n\n").map((p) => {
    const item = { text: p, offset };
    offset += p.length + 2;
    return item;
  });
}

function SourceBox({ doc }: { doc: Doc }) {
  if (doc.kind === "sentencia") {
    return (
      <aside aria-label="Fuente" className="rounded border border-line bg-surface px-4 py-3 font-mono text-xs space-y-1">
        <p className="text-ink-muted">
          <span style={{ color: "var(--color-accent)", opacity: 0.6 }}>// </span>
          Cargado el {formatInstant(doc.fetchedAt) ?? "—"}
          {doc.sourceUrl && (
            <>
              {" · "}
              <a href={doc.sourceUrl} className="text-accent underline hover:no-underline" target="_blank" rel="noreferrer">
                {doc.source === "bjn" ? "ver en BJN" : "ver fuente"}
              </a>
            </>
          )}
        </p>
      </aside>
    );
  }
  const stale = doc.source === "impo" ? staleDays(doc.fetchedAt) : null;
  return (
    <aside aria-label="Fuente y vigencia" className="font-mono text-xs">
      {stale !== null && (
        <p className="mb-1 font-semibold" style={{ color: "var(--color-accent)" }}>
          Sin verificar hace {stale} días — puede haber cambiado.
        </p>
      )}
      <details className="group">
        <summary className="flex cursor-pointer list-none items-baseline gap-x-2 text-ink-muted transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
          <span aria-hidden="true" className="inline-block shrink-0 transition-transform group-open:rotate-90">▸</span>
          <span className="min-w-0">
            Texto al {formatInstant(doc.fetchedAt) ?? "—"}
            {doc.sourceLegend ? ` · IMPO: «${doc.sourceLegend}»` : ""} · versión no oficial
          </span>
        </summary>
        <div className="mt-2 space-y-2 rounded border border-line bg-surface px-4 py-3">
          {doc.sourceUrl && (
            <p>
              <a href={doc.sourceUrl} className="text-accent underline hover:no-underline" target="_blank" rel="noreferrer">
                Ver en IMPO
              </a>
            </p>
          )}
          {doc.source === "impo" && <p className="text-ink-muted leading-relaxed">Fuente: IMPO – Centro de Información Oficial, base de normas. {IMPO_CHANGES}.</p>}
          {doc.source === "impo" && doc.sourceUrl && <UpdateButton sourceUrl={doc.sourceUrl} documentId={doc.id} />}
        </div>
      </details>
        {/* la atribución que pide la licencia queda siempre a la vista */}
        {doc.source === "impo" && (
          <p className="mt-1 pl-[1.1rem] text-ink-muted">
            Fuente: IMPO, bajo la{" "}
            <a href={IMPO_LICENSE_URL} className="underline hover:no-underline" target="_blank" rel="noreferrer">
              {IMPO_LICENSE_NAME}
            </a>
            .
          </p>
        )}
    </aside>
  );
}

function Article({
  doc,
  judgment,
  impoRefs,
  textRefs,
  links,
  section,
  terms,
  notes,
  favorite,
  loaded,
  citationSpans,
  history,
  articleAnchors,
  judgmentCites = 0,
}: {
  doc: Doc;
  judgment: CiteJudgment | null;
  impoRefs: ImpoRef[];
  textRefs: LinkEnd[];
  links: ManualLinkView[];
  section: Section;
  terms: string[];
  notes: Note[];
  favorite: boolean;
  loaded: Map<string, string>;
  citationSpans?: CitationSpan[];
  history: SectionSnapshot[];
  articleAnchors: Map<string, string>;
  judgmentCites?: number;
}) {
  const documentId = doc.id;
  const anchor = anchorFor(section.key);
  const isArticle = section.level === "articulo";
  const unnumbered = isArticle && !section.number && Boolean(section.heading); // el preámbulo de un tratado
  const label = unnumbered ? section.heading! : isArticle ? `Artículo ${section.number}` : section.number ? `Disposición ${section.number}` : "Texto de la sentencia";
  const missing = section.sourceState === "missing_in_source";
  const vig = isArticle ? vigencia(section.text, section.sourceNotes, section.sourceNoteLinks) : null;
  const badge = vig?.status === "derogado" ? (/^derogad/i.test(vig.lines[0].text) ? "derogado" : "sin texto vigente") : vig?.status === "parcial" ? "vigencia parcial" : null;
  const ownLine = !section.text && vig?.status === "vigente" && section.sourceNotes ? noteLines(section.sourceNotes, section.sourceNoteLinks)[0] : null;
  return (
    <article
      id={anchor}
      data-label={unnumbered ? section.heading!.toLowerCase() : isArticle ? `art. ${section.number}` : section.number ? `disp. ${section.number}` : ""}
      data-vig={vig?.status ?? "vigente"}
      className="-mx-2 mt-5 rounded border border-transparent px-3 py-2 transition-colors target:border-line target:bg-surface"
    >
      <h3 className="flex items-start gap-1">
        <span className="flex-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <a
            href={`#${anchor}`}
            className="font-mono text-xs font-bold uppercase tracking-widest transition-colors hover:drop-shadow-[0_0_6px_rgba(var(--accent-c),0.5)]"
            style={{ color: "var(--color-accent)", letterSpacing: "0.12em" }}
          >
            {label}
          </a>
          {section.heading && !unnumbered && (
            <span className="font-serif text-sm font-normal italic text-ink-muted">
              <Highlighted text={section.heading} terms={terms} />
            </span>
          )}
          {badge && (
            <span
              className="inline-block rounded px-1.5 font-mono text-xs font-bold"
              style={
                vig?.status === "derogado"
                  ? { color: "var(--color-vig-derogado-text)", background: "var(--color-vig-derogado-bg)", border: "1px solid var(--color-vig-derogado-border)" }
                  : { color: "var(--color-vig-parcial-text)", background: "var(--color-vig-parcial-bg)", border: "1px solid var(--color-vig-parcial-border)" }
              }
            >
              {badge}
            </span>
          )}
        </span>
        {isArticle && <CopyLink href={`/doc/${documentId}#${anchor}`} label={label} />}
        {isArticle && <CiteButton documentId={documentId} sectionId={section.id} />}
        {isArticle && <FavoriteButton documentId={documentId} sectionId={section.id} active={favorite} what={`el artículo ${section.number}`} />}
      </h3>

      {missing && (
        <p className="mt-1 font-mono text-xs" style={{ color: "var(--color-accent)" }}>
          // Este artículo ya no figura en IMPO desde la última actualización.
        </p>
      )}
      {vig && vig.status !== "vigente" && (
        <div
          role="note"
          className="mt-2 rounded border px-3 py-2 font-mono text-xs"
          style={
            vig.status === "derogado"
              ? { borderColor: "var(--color-vig-derogado-border)", background: "var(--color-vig-derogado-bg)" }
              : { borderColor: "var(--color-vig-parcial-border)", background: "var(--color-vig-parcial-bg)" }
          }
        >
          <p className="font-bold mb-1" style={{ color: vig.status === "derogado" ? "var(--color-vig-derogado-text)" : "var(--color-vig-parcial-text)" }}>
            {vig.status === "derogado" ? "Este artículo no tiene texto vigente." : "Parte de este artículo ya no rige:"}
          </p>
          {vig.lines.map((line, i) => (
            <p key={i} className="text-ink-muted"><NoteLineView line={line} loaded={loaded} /></p>
          ))}
        </div>
      )}

      {section.text ? (
        <div className="mt-3 space-y-3 font-serif text-reading leading-relaxed text-ink max-w-[65ch]">
          {paragraphs(section.text).map(({ text: p, offset }, i) => (
            <p key={i}>
              {citationSpans?.length
                ? <CitedText text={p} offset={offset} spans={citationSpans} terms={terms} />
                : <CrossRefText text={p} terms={terms} articleAnchors={articleAnchors} docId={documentId} />}
            </p>
          ))}
        </div>
      ) : vig?.status === "derogado" ? null : ownLine ? (
        <p className="mt-2 font-mono text-xs text-ink-muted">
          Sin texto propio. <NoteLineView line={ownLine} loaded={loaded} />
        </p>
      ) : (
        <p className="mt-2 font-mono text-xs italic text-ink-muted">Sin texto en la fuente.</p>
      )}

      {notes.length > 0 && (
        <div className="mt-3 space-y-2">
          {notes.map((n) => <NoteItem key={n.id} note={n} />)}
        </div>
      )}

      <div className="art-tools mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-2">
        {section.sourceNotes && (
          <details>
            <summary className="cursor-pointer font-mono text-xs text-ink-muted hover:text-accent transition-colors">
              // notas IMPO
            </summary>
            <div className="mt-1 pl-3 border-l border-line">
              <SourceNotes text={section.sourceNotes} links={section.sourceNoteLinks} loaded={loaded} />
            </div>
          </details>
        )}
        <NoteEditor documentId={documentId} sectionId={section.id} />
        {isArticle && history.length > 0 && (
          <SectionHistory snapshots={history} currentText={section.text} />
        )}
        {!judgment && <LinksPanel documentId={documentId} sectionId={section.id} impoRefs={impoRefs} textRefs={textRefs} manual={links} />}
        {judgmentCites > 0 && section.number && (
          <Link
            href={`/sentencias?cita=${encodeURIComponent(`${documentId}:${section.number.toLowerCase()}`)}`}
            className="font-mono text-xs text-ink-muted hover:text-accent transition-colors"
            title="Sentencias de la base que citan este artículo en su texto (cita detectada)"
          >
            ⚖ {judgmentCites} sentencia{judgmentCites === 1 ? "" : "s"} lo cita{judgmentCites === 1 ? "" : "n"}
          </Link>
        )}
      </div>
    </article>
  );
}
