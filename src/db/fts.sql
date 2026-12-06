-- Búsqueda de texto completo. Se aplica después de las migraciones de Drizzle.
-- remove_diacritics 2: "proceso" encuentra "procesó"; "accion" encuentra "acción".
-- Tablas de contenido externo: el texto vive en sections/notes; FTS guarda solo el índice.

create virtual table if not exists sections_fts using fts5(
  heading, text, source_notes,
  content='sections', content_rowid='rowid',
  tokenize='unicode61 remove_diacritics 2'
);

create trigger if not exists sections_ai after insert on sections begin
  insert into sections_fts(rowid, heading, text, source_notes)
  values (new.rowid, new.heading, new.text, new.source_notes);
end;
create trigger if not exists sections_ad after delete on sections begin
  insert into sections_fts(sections_fts, rowid, heading, text, source_notes)
  values ('delete', old.rowid, old.heading, old.text, old.source_notes);
end;
create trigger if not exists sections_au after update on sections begin
  insert into sections_fts(sections_fts, rowid, heading, text, source_notes)
  values ('delete', old.rowid, old.heading, old.text, old.source_notes);
  insert into sections_fts(rowid, heading, text, source_notes)
  values (new.rowid, new.heading, new.text, new.source_notes);
end;

create virtual table if not exists notes_fts using fts5(
  body,
  content='notes', content_rowid='rowid',
  tokenize='unicode61 remove_diacritics 2'
);

create trigger if not exists notes_ai after insert on notes begin
  insert into notes_fts(rowid, body) values (new.rowid, new.body);
end;
create trigger if not exists notes_ad after delete on notes begin
  insert into notes_fts(notes_fts, rowid, body) values ('delete', old.rowid, old.body);
end;
create trigger if not exists notes_au after update on notes begin
  insert into notes_fts(notes_fts, rowid, body) values ('delete', old.rowid, old.body);
  insert into notes_fts(rowid, body) values (new.rowid, new.body);
end;
