-- Documenti del cantiere: nuova cartella "Fatture".
--
-- Da eseguire dopo 0020_preventivi_registrato_da.sql.
-- Si può rieseguire senza errori.

alter type public.document_category add value if not exists 'invoice';
