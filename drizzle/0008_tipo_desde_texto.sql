-- Vuelve a leer la cabecera de las sentencias sin tipo, para completarlo desde el texto en segundo plano.
UPDATE `judgments` SET `header_date` = NULL WHERE `judgment_type` IS NULL;
