BEGIN;
CREATE TABLE tenant(id text PRIMARY KEY,name text NOT NULL);
CREATE TABLE entity(
 tenant text REFERENCES tenant(id), id text, name text NOT NULL,
 region char(2) NOT NULL, timezone text NOT NULL,
 PRIMARY KEY(tenant,id)
);
CREATE TABLE person(
 tenant text, id text, entity text NOT NULL, manager text,
 name text NOT NULL, title text NOT NULL,
 PRIMARY KEY(tenant,id), FOREIGN KEY(tenant,entity) REFERENCES entity(tenant,id),
 FOREIGN KEY(tenant,manager) REFERENCES person(tenant,id), CHECK(manager<>id)
);
CREATE INDEX people_reports ON person(tenant,manager,id);
CREATE INDEX people_entities ON person(tenant,entity,id);
CREATE TABLE membership(
 tenant text, person text, role text NOT NULL CHECK(role IN ('hr','manager','employee')),
 PRIMARY KEY(tenant,person), FOREIGN KEY(tenant,person) REFERENCES person(tenant,id)
);
CREATE TABLE absence(
 tenant text, id uuid, person text NOT NULL, approver text NOT NULL, kind text NOT NULL CHECK(kind IN ('annual','unpaid')),
 starts date NOT NULL, ends date NOT NULL, state text NOT NULL DEFAULT 'manager' CHECK(state IN ('manager','hr','approved','declined','withdrawn')),
 version integer NOT NULL DEFAULT 1, created timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant,id), FOREIGN KEY(tenant,person) REFERENCES person(tenant,id),
 FOREIGN KEY(tenant,approver) REFERENCES person(tenant,id), CHECK(starts<=ends), CHECK(person<>approver)
);
CREATE INDEX absence_person_day ON absence(tenant,person,starts,ends);
CREATE INDEX absence_hr ON absence(tenant,state,created DESC,id);
CREATE INDEX absence_manager ON absence(tenant,approver,state,created DESC,id);
CREATE TABLE audit(
 tenant text, id bigint GENERATED ALWAYS AS IDENTITY, actor text NOT NULL, request uuid NOT NULL,
 from_state text, to_state text NOT NULL, at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant,id), FOREIGN KEY(tenant,actor) REFERENCES person(tenant,id),
 FOREIGN KEY(tenant,request) REFERENCES absence(tenant,id)
);
CREATE INDEX audit_request ON audit(tenant,request,id);
ALTER TABLE tenant ENABLE ROW LEVEL SECURITY; ALTER TABLE tenant FORCE ROW LEVEL SECURITY;
CREATE POLICY isolate ON tenant USING (id = nullif(current_setting('arrow.tenant',true),'')) WITH CHECK (id = nullif(current_setting('arrow.tenant',true),''));
ALTER TABLE entity ENABLE ROW LEVEL SECURITY; ALTER TABLE entity FORCE ROW LEVEL SECURITY;
CREATE POLICY isolate ON entity USING (tenant = nullif(current_setting('arrow.tenant',true),'')) WITH CHECK (tenant = nullif(current_setting('arrow.tenant',true),''));
ALTER TABLE person ENABLE ROW LEVEL SECURITY; ALTER TABLE person FORCE ROW LEVEL SECURITY;
CREATE POLICY isolate ON person USING (tenant = nullif(current_setting('arrow.tenant',true),'')) WITH CHECK (tenant = nullif(current_setting('arrow.tenant',true),''));
ALTER TABLE membership ENABLE ROW LEVEL SECURITY; ALTER TABLE membership FORCE ROW LEVEL SECURITY;
CREATE POLICY isolate ON membership USING (tenant = nullif(current_setting('arrow.tenant',true),'')) WITH CHECK (tenant = nullif(current_setting('arrow.tenant',true),''));
ALTER TABLE absence ENABLE ROW LEVEL SECURITY; ALTER TABLE absence FORCE ROW LEVEL SECURITY;
CREATE POLICY isolate ON absence USING (tenant = nullif(current_setting('arrow.tenant',true),'')) WITH CHECK (tenant = nullif(current_setting('arrow.tenant',true),''));
ALTER TABLE audit ENABLE ROW LEVEL SECURITY; ALTER TABLE audit FORCE ROW LEVEL SECURITY;
CREATE POLICY isolate ON audit USING (tenant = nullif(current_setting('arrow.tenant',true),'')) WITH CHECK (tenant = nullif(current_setting('arrow.tenant',true),''));
-- Migration/bootstrap runs as a privileged operator; app connections use a
-- separately provisioned LOGIN role granted arrow_app, never the operator.
CREATE ROLE arrow_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO arrow_app;
GRANT SELECT ON tenant,entity,person,membership,absence,audit TO arrow_app;
GRANT INSERT ON absence,audit TO arrow_app;
GRANT UPDATE(state,version) ON absence TO arrow_app;
GRANT SELECT, UPDATE ON audit_id_seq TO arrow_app;
COMMIT;
