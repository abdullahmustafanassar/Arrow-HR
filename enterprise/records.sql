BEGIN;
CREATE TABLE work_profile (
 tenant text NOT NULL, person text NOT NULL, phone text NOT NULL DEFAULT '',
 department text NOT NULL DEFAULT '', cost_center text NOT NULL DEFAULT '',
 version int NOT NULL DEFAULT 1,
 PRIMARY KEY (tenant,person), FOREIGN KEY(tenant,person) REFERENCES person(tenant,id)
);
CREATE TABLE profile_event (
 tenant text NOT NULL, person text NOT NULL, version int NOT NULL, actor text NOT NULL,
 fields text[] NOT NULL, at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant,person,version),
 FOREIGN KEY(tenant,person) REFERENCES person(tenant,id),
 FOREIGN KEY(tenant,actor) REFERENCES person(tenant,id)
);
ALTER TABLE work_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_profile FORCE ROW LEVEL SECURITY;
ALTER TABLE profile_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE profile_event FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON work_profile USING (tenant=nullif(current_setting('arrow.tenant',true),'')) WITH CHECK (tenant=nullif(current_setting('arrow.tenant',true),''));
CREATE POLICY tenant_scope ON profile_event USING (tenant=nullif(current_setting('arrow.tenant',true),'')) WITH CHECK (tenant=nullif(current_setting('arrow.tenant',true),''));
GRANT SELECT,INSERT ON work_profile,profile_event TO arrow_app;
GRANT UPDATE(phone,department,cost_center,version) ON work_profile TO arrow_app;
COMMIT;
