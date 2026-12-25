-- Run once on a new Supabase project, before the first migration. Replace the password first.
-- The game gets its own login and its own schema. Supabase publishes only "public" through
-- its web API, so nothing here can be read with the project's public key.
CREATE ROLE sitta_app LOGIN PASSWORD 'REPLACE_ME' NOSUPERUSER NOCREATEDB NOCREATEROLE;
GRANT sitta_app TO postgres;
CREATE SCHEMA sitta AUTHORIZATION sitta_app;
REVOKE ALL ON SCHEMA sitta FROM PUBLIC;
ALTER ROLE sitta_app SET search_path = sitta;
