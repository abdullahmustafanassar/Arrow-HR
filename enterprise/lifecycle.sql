BEGIN;
CREATE TABLE lifecycle (
 tenant text NOT NULL,id uuid,person text NOT NULL,kind text NOT NULL CHECK(kind IN ('onboard','offboard')),
 created_by text NOT NULL,created timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant,id), UNIQUE(tenant,person,kind),
 FOREIGN KEY(tenant,person) REFERENCES person(tenant,id),
 FOREIGN KEY(tenant,created_by) REFERENCES person(tenant,id)
);
CREATE TABLE lifecycle_task (
 tenant text NOT NULL, journey uuid, step text, owner text NOT NULL,
 actor text, completed timestamptz,
 PRIMARY KEY(tenant,journey,step),
 FOREIGN KEY(tenant,journey) REFERENCES lifecycle(tenant,id),
 FOREIGN KEY(tenant,owner) REFERENCES person(tenant,id),
 FOREIGN KEY(tenant,actor) REFERENCES person(tenant,id),
 CHECK((actor IS NULL)=(completed IS NULL))
);
CREATE TABLE lifecycle_event (
 tenant text NOT NULL, journey uuid, step text NOT NULL, actor text NOT NULL, at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant,journey,step),
 FOREIGN KEY(tenant,journey) REFERENCES lifecycle(tenant,id),
 FOREIGN KEY(tenant,actor) REFERENCES person(tenant,id)
);
CREATE INDEX lifecycle_owner ON lifecycle_task(tenant,owner,journey);
CREATE INDEX lifecycle_recent ON lifecycle(tenant,created DESC,id);
ALTER TABLE lifecycle ENABLE ROW LEVEL SECURITY;
ALTER TABLE lifecycle FORCE ROW LEVEL SECURITY;
ALTER TABLE lifecycle_task ENABLE ROW LEVEL SECURITY;
ALTER TABLE lifecycle_task FORCE ROW LEVEL SECURITY;
ALTER TABLE lifecycle_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE lifecycle_event FORCE ROW LEVEL SECURITY;
CREATE POLICY only_tenant ON lifecycle USING(tenant=nullif(current_setting('arrow.tenant',true),'')) WITH CHECK(tenant=nullif(current_setting('arrow.tenant',true),''));
CREATE POLICY only_tenant ON lifecycle_task USING(tenant=nullif(current_setting('arrow.tenant',true),'')) WITH CHECK(tenant=nullif(current_setting('arrow.tenant',true),''));
CREATE POLICY only_tenant ON lifecycle_event USING(tenant=nullif(current_setting('arrow.tenant',true),'')) WITH CHECK(tenant=nullif(current_setting('arrow.tenant',true),''));
GRANT SELECT,INSERT ON lifecycle,lifecycle_task,lifecycle_event TO arrow_app;
GRANT UPDATE(actor,completed) ON lifecycle_task TO arrow_app;
COMMIT;
