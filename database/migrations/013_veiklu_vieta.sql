-- 013: tiksli veiklos vieta mokinio 3D žemėlapyje (/mokinys/zemelapis).
-- Organizacija, kurdama veiklą, įrašo adresą, o žemėlapyje pažymimas taškas (platuma ir ilguma).
-- Senos veiklos be taško žemėlapyje rodomos jų rajono viduryje.
-- Paleisti vieną kartą po 012: hPanel -> Duomenų bazės -> phpMyAdmin -> pasirinkti bazę -> SQL -> įklijuoti -> Vykdyti.

ALTER TABLE activities
  ADD COLUMN lat DECIMAL(8,6) NULL AFTER address,   -- platuma, pvz. 54.682400
  ADD COLUMN lng DECIMAL(9,6) NULL AFTER lat;       -- ilguma, pvz. 25.248900

INSERT INTO migrations (name) VALUES ('013_veiklu_vieta');
