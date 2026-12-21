-- Las «no encontradas» se buscaron solo en los primeros 100 resultados de su número: se vuelven a buscar en todos.
UPDATE `judgments` SET `bjn_checked_at` = NULL, `bjn_not_found` = NULL WHERE `bjn_not_found` = 1;
