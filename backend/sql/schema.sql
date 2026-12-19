BEGIN;
CREATE ROLE atlas_api NOLOGIN;
CREATE SCHEMA atlas;
REVOKE ALL ON SCHEMA atlas FROM PUBLIC;
GRANT USAGE ON SCHEMA atlas TO atlas_api;
ALTER ROLE atlas_api SET search_path TO atlas, pg_catalog;
SET LOCAL search_path TO atlas, pg_catalog;
CREATE FUNCTION atlas_round(double precision, integer) RETURNS numeric
LANGUAGE SQL IMMUTABLE STRICT SET search_path = pg_catalog AS 'SELECT round($1::numeric,$2)';
REVOKE ALL ON FUNCTION atlas_round(double precision,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION atlas_round(double precision,integer) TO atlas_api;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA atlas TO atlas_api;
COMMIT;
