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
import { ensureCitationIndex, incomingTextRefs, normCitationSpans } from "@/lib/normCitations";
import { FavoriteButton } from "@/components/FavoriteButton";
import { Highlighted } from "@/components/Highlighted";
import { NoteEditor } from "@/components/NoteEditor";
import { NoteItem } from "@/components/NoteItem";
import { NoteLineView, SourceNotes } from "@/components/SourceNotes";
import { noteLines, vigencia } from "@/lib/vigencia";
import { guessCpp } from "@/lib/judgmentText";
import { staleDays } from "@/lib/stale";

const CPP_NAME = { "2017": "CPP de 2017 (Ley 19.293)", "1980": "CPP de 1980 (Decreto-Ley 15.032)" } as const;
import { favoritesForDocument, notesForDocument } from "@/lib/annotations";
import { getDocument, type DocumentWithSections } from "@/lib/documents";
import { formatCivilDate, formatInstant } from "@/lib/format";
import { countHits, termsOf } from "@/lib/highlight";
import { loadedDocumentPaths } from "@/lib/impoLinks";
import { LEVEL_LABEL, docLabel } from "@/lib/labels";
import { Suspense } from "react";
import { anchorFor } from "@/lib/search";
import { citations, type CiteJudgment } from "@/lib/cite";
import { getJudgment, listJudgments } from "@/lib/judgments";
import { incomingImpoRefs, manualLinksForDocument, type ImpoRef, type LinkEnd, type ManualLinkView } from "@/lib/links";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/doc/[id]">): Promise<Metadata> {
  const { id } = await params;
  const data = getDocument(getDb(), id);
  return { title: data ? (data.doc.shortTitle ?? data.doc.title) : "Norma no encontrada" };
}

function headingClass(level: string) {
  switch (level) {
    case "parte":
    case "libro":
      return "mt-12 font-serif text-2xl font-semibold";
    case "titulo":
      return "mt-10 font-serif text-xl font-semibold";
    case "capitulo":
      return "mt-8 font-serif text-lg font-semibold";
    default:
      return "mt-6 font-serif text-base font-semibold uppercase tracking-wide text-ink-muted";
  }
}

type Section = DocumentWithSections["sections"][number];
type Note = ReturnType<typeof notesForDocument>[number];
type Doc = DocumentWithSections["doc"];

const TARGETS_LIST = "destinos-vinculo";

function citeOptions(doc: Doc, section: Section | null, judgment: CiteJudgment | null) {
  const c = citations(doc, section, judgment);
  const options = [
    { label: "Corta", text: c.corta },
    { label: "Completa", text: c.completa },
    { label: "Con fuente y fecha", text: c.conFuente },
    ...(c.conTexto && section?.level === "articulo" ? [{ label: "Con el texto", text: c.conTexto }] : []),
  ];
  // sin fecha de IMPO (sentencias) "con fuente" coincide con "completa": no repetir
  return options.filter((o, i) => options.findIndex((x) => x.text === o.text) === i);
}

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
  const articleCount = sections.filter((s) => s.level === "articulo").length;
  const hits = terms.length
    ? sections.reduce((n, s) => n + countHits(s.heading, terms) + countHits(s.text, terms), 0)
    : 0;
  const docNotes = notesBySection.get("") ?? [];
  const judgment = doc.kind === "sentencia" ? getJudgment(db, id) : null;
  const impoRefs = incomingImpoRefs(db, id);
  // en una norma, las citas del texto se muestran como enlaces y alimentan «Citado en el texto de»
  if (!judgment) ensureCitationIndex(db);
  const normSpans = judgment ? null : normCitationSpans(db, id, sections);
  const textRefs = judgment ? null : incomingTextRefs(db, id);
  const linksBySection = new Map<string, ManualLinkView[]>();
  for (const l of manualLinksForDocument(db, id)) {
    const k = l.localSectionId ?? "";
    linksBySection.set(k, [...(linksBySection.get(k) ?? []), l]);
  }
  const judgmentsList = listJudgments(db).filter((j) => j.documentId !== id);
  // en una sentencia, las citas a normas se detectan al vuelo sobre su único bloque de texto
  const judgmentText = judgment ? (sections.find((s) => s.level === "disposicion")?.text ?? "") : "";
  const cited = judgment ? citationProposals(db, id, judgmentText) : null;
  // sin código indicado y con citas al «CPP» a secas: se avisa, con la sugerencia si la hay
  const citesBareCpp = Boolean(judgment && !judgment.cpp && cited?.proposals.some((p) => /^CPP(,|$)/.test(p.label)));
  const cppGuess = citesBareCpp ? guessCpp(judgmentText, judgment?.iue ?? undefined) : null;
  const history = judgment ? caseHistory(db, id) : [];
  const previousId = judgment ? previousInstance(db, id) : null;
  const instanceOptions = judgment
    ? judgmentsList
        .filter((j) => !judgment.decidedAt || !j.decidedAt || j.decidedAt <= judgment.decidedAt)
        .map((j) => ({ documentId: j.documentId, label: [j.shortTitle, formatCivilDate(j.decidedAt)].filter(Boolean).join(" · ") }))
    : [];

  return (
    <div className="mx-auto max-w-reading">
      <header className="space-y-3 pb-4">
        {doc.shortTitle && <p className="text-sm font-medium uppercase tracking-wide text-accent">{doc.shortTitle}</p>}
        <h1 className="font-serif text-3xl font-semibold leading-tight">
          {doc.title}
          <FavoriteButton documentId={doc.id} sectionId={null} active={favs.has("")} what={judgment ? "la sentencia" : "la norma"} />
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <CiteButton options={citeOptions(doc, null, judgment)} />
          {judgment && (
            <>
              <Link href={`/sentencias/nueva?id=${doc.id}`} className="text-sm text-accent underline">
                Editar datos
              </Link>
              <JudgmentDelete documentId={doc.id} />
            </>
          )}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {judgment && (
            <>
              <dt className="text-ink-muted">Sede</dt>
              <dd>{judgment.court}</dd>
              {judgment.decidedAt && (
                <>
                  <dt className="text-ink-muted">Fecha</dt>
                  <dd>{formatCivilDate(judgment.decidedAt)}</dd>
                </>
              )}
              {judgment.iue && (
                <>
                  <dt className="text-ink-muted">IUE</dt>
                  <dd>{judgment.iue}</dd>
                </>
              )}
              {judgment.matter && (
                <>
                  <dt className="text-ink-muted">Materia</dt>
                  <dd>{judgment.matter}</dd>
                </>
              )}
              {judgment.judges && (
                <>
                  <dt className="text-ink-muted">Integración</dt>
                  <dd>{judgment.judges}</dd>
                </>
              )}
              {(judgment.cpp || citesBareCpp) && (
                <>
                  <dt className="text-ink-muted">Código procesal</dt>
                  <dd>
                    {judgment.cpp ? (
                      CPP_NAME[judgment.cpp]
                    ) : (
                      <span>
                        Sin indicar: «CPP» a secas se toma como el de 2017.{" "}
                        {cppGuess?.cpp === "1980" && <strong className="font-medium text-accent">Las pistas apuntan al CPP de 1980 ({cppGuess.why}). </strong>}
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
          {doc.number && !judgment && (
            <>
              <dt className="text-ink-muted">Número</dt>
              <dd>
                {doc.number}
                {doc.year ? ` (${doc.year})` : ""}
              </dd>
            </>
          )}
          {doc.promulgatedAt && !judgment && (
            <>
              <dt className="text-ink-muted">Promulgación</dt>
              <dd>{formatCivilDate(doc.promulgatedAt)}</dd>
            </>
          )}
          {doc.publishedAt && (
            <>
              <dt className="text-ink-muted">Publicación</dt>
              <dd>{formatCivilDate(doc.publishedAt)}</dd>
            </>
          )}
          {!judgment && (
            <>
              <dt className="text-ink-muted">Artículos</dt>
              <dd>
                {articleCount} · <Link href={`/doc/${doc.id}/indice`} className="text-accent underline">ver índice</Link>
              </dd>
            </>
          )}
        </dl>
        <SourceBox doc={doc} />
        {judgment && (
          <CaseHistory
            documentId={doc.id}
            history={history}
            candidates={sameIueCandidates(db, id, history)}
            options={instanceOptions}
            previousId={previousId}
          />
        )}
        <section aria-label="Notas sobre la norma" className="space-y-2">
          {docNotes.map((n) => (
            <NoteItem key={n.id} note={n} />
          ))}
          <NoteEditor documentId={doc.id} sectionId={null} label={judgment ? "+ Nota sobre la sentencia" : "+ Nota sobre toda la norma"} />
        </section>
        <LinksPanel
          documentId={doc.id}
          sectionId={null}
          impoRefs={[]}
          manual={linksBySection.get("") ?? []}
          listId={TARGETS_LIST}
          defaultOpen={Boolean(judgment)}
        />
        {cited && <CitationsPanel documentId={doc.id} proposals={cited.proposals} />}
        <datalist id={TARGETS_LIST}>
          {judgmentsList.map((j) => (
            <option key={j.documentId} value={`Sentencia: ${j.title}`} />
          ))}
        </datalist>
      </header>

      {/* antes del texto: así el aviso queda al alcance del teclado, aunque se vea abajo */}
      <Suspense>
        <ReadingTracker key={doc.id} documentId={doc.id} docLabel={docLabel(doc)} />
      </Suspense>
      <div className="sticky top-[3.6rem] z-[5] -mx-2 border-y border-line bg-paper/95 px-2 py-2 backdrop-blur">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <DocFind query={query} total={hits} />
          </div>
          <FontSize />
        </div>
      </div>

      <div className="pb-16">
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
    </div>
  );
}

/** Párrafos con su posición en el texto completo (para ubicar las citas detectadas). */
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
      <aside aria-label="Fuente" className="rounded border border-line bg-surface p-3 text-sm">
        <p>
          Texto cargado a mano el {formatInstant(doc.fetchedAt) ?? "—"}
          {doc.sourceUrl ? (
            <>
              {" · "}
              <a href={doc.sourceUrl} className="text-accent underline" target="_blank" rel="noreferrer">
                {doc.source === "bjn" ? "ver en la BJN" : "ver fuente"}
              </a>
            </>
          ) : null}
          .
        </p>
      </aside>
    );
  }
  return (
    <aside aria-label="Fuente y vigencia" className="rounded border border-line bg-surface p-3 text-sm">
      <p>
        <strong>Texto al {formatInstant(doc.fetchedAt) ?? "—"}</strong>
        {doc.sourceLegend ? ` · IMPO lo informa como “${doc.sourceLegend}”` : ""}.
      </p>
      {doc.source === "impo" && staleDays(doc.fetchedAt) !== null && (
        <p className="mt-1 font-medium text-accent">
          Hace {staleDays(doc.fetchedAt)} días que no se verifica contra IMPO: puede haber cambiado. Corré{" "}
          <code>npm run check-updates</code>.
        </p>
      )}
      <p className="mt-1 text-ink-muted">
        Versión no oficial. Antes de citarlo, verificá la vigencia en la fuente
        {doc.sourceUrl && (
          <>
            {": "}
            <a href={doc.sourceUrl} className="text-accent underline" target="_blank" rel="noreferrer">
              ver en IMPO
            </a>
          </>
        )}
        .
      </p>
      {doc.source === "impo" && (
        <p className="mt-1 text-xs text-ink-muted">
          Fuente: IMPO – Centro de Información Oficial. Datos reutilizados bajo la Licencia de Datos Abiertos – Uruguay
          (Decreto 54/017).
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
}) {
  const documentId = doc.id;
  const anchor = anchorFor(section.key);
  const isArticle = section.level === "articulo";
  const label = isArticle ? `Artículo ${section.number}` : section.number ? `Disposición ${section.number}` : "Texto de la sentencia";
  const missing = section.sourceState === "missing_in_source";
  const vig = isArticle ? vigencia(section.text, section.sourceNotes, section.sourceNoteLinks) : null;
  const badge = vig?.status === "derogado" ? (/^derogad/i.test(vig.lines[0].text) ? "derogado" : "sin texto vigente") : vig?.status === "parcial" ? "vigencia parcial" : null;
  const ownLine = !section.text && vig?.status === "vigente" && section.sourceNotes ? noteLines(section.sourceNotes, section.sourceNoteLinks)[0] : null;
  return (
    <article id={anchor} data-label={isArticle ? `art. ${section.number}` : section.number ? `disp. ${section.number}` : ""} className="-mx-2 mt-6 rounded px-2 py-1">
      <h3 className="flex items-start gap-1 font-serif text-base font-semibold">
        <span className="flex-1">
          <a href={`#${anchor}`} className="hover:underline">
            {label}
          </a>
          {section.heading && (
            <span className="font-normal italic">
              {" · "}
              <Highlighted text={section.heading} terms={terms} />
            </span>
          )}
          {badge && <span className="ml-2 inline-block rounded bg-accent-soft px-1.5 align-middle font-sans text-xs font-medium text-accent">{badge}</span>}
        </span>
        {isArticle && <CiteButton options={citeOptions(doc, section, judgment)} />}
        {isArticle && <FavoriteButton documentId={documentId} sectionId={section.id} active={favorite} what={`el artículo ${section.number}`} />}
      </h3>
      {missing && (
        <p className="mt-1 text-sm text-accent">Este artículo ya no figura en IMPO desde la última actualización.</p>
      )}
      {vig && vig.status !== "vigente" && (
        <div role="note" className="mt-2 rounded border border-accent/30 bg-accent-soft px-3 py-2 text-sm">
          <p className="font-medium text-accent">{vig.status === "derogado" ? "Este artículo no tiene texto vigente." : "Parte de este artículo ya no rige:"}</p>
          {vig.lines.map((line, i) => (
            <p key={i}>
              <NoteLineView line={line} loaded={loaded} />
            </p>
          ))}
        </div>
      )}
      {section.text ? (
        <div className="mt-2 space-y-3 font-serif text-reading leading-relaxed">
          {paragraphs(section.text).map(({ text: p, offset }, i) => (
            <p key={i}>
              {citationSpans?.length ? <CitedText text={p} offset={offset} spans={citationSpans} terms={terms} /> : <Highlighted text={p} terms={terms} />}
            </p>
          ))}
        </div>
      ) : vig?.status === "derogado" ? null : ownLine ? (
        <p className="mt-2 text-sm text-ink-muted">
          <span className="italic">Sin texto propio. </span>
          <NoteLineView line={ownLine} loaded={loaded} />
        </p>
      ) : (
        <p className="mt-2 text-sm italic text-ink-muted">Sin texto en la fuente.</p>
      )}
      {section.sourceNotes && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-ink-muted">Notas de IMPO</summary>
          <SourceNotes text={section.sourceNotes} links={section.sourceNoteLinks} loaded={loaded} />
        </details>
      )}
      <div className="mt-2 space-y-2">
        {notes.map((n) => (
          <NoteItem key={n.id} note={n} />
        ))}
        <NoteEditor documentId={documentId} sectionId={section.id} />
      </div>
      {!judgment && <LinksPanel documentId={documentId} sectionId={section.id} impoRefs={impoRefs} textRefs={textRefs} manual={links} listId={TARGETS_LIST} />}
    </article>
  );
}
