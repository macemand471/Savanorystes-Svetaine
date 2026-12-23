-- 022: mokyklos veikla visai mokyklai. Mokykla jungikliu pasirenka, kad veiklą matytų visi jos mokiniai
-- (visų jos ir jos patvirtintų mokytojų klasių, taip pat sukurtų vėliau), o kitų mokyklų mokiniai – ne.
-- Senos veiklos lieka kaip buvusios: jas mato tik pažymėtos klasės (0).
-- Paleisti vieną kartą po 021: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.

ALTER TABLE school_activities ADD COLUMN school_wide TINYINT(1) NOT NULL DEFAULT 0 AFTER spots;

INSERT INTO migrations (name) VALUES ('022_veikla_visai_mokyklai');
