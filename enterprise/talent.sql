BEGIN;
CREATE TABLE talent_review (
 tenant text NOT NULL,id uuid NOT NULL,person text NOT NULL,manager text NOT NULL,cycle text NOT NULL,
 goal text NOT NULL, progress int NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
 stage text NOT NULL DEFAULT 'self' CHECK(stage IN ('self','manager','complete')),
 reflection text,feedback text,development text,development_done boolean NOT NULL DEFAULT false,
 version int NOT NULL DEFAULT 1,created timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant,id), UNIQUE(tenant,person,cycle), CHECK(person<>manager),
 CHECK((stage='self')=(reflection IS NULL)), CHECK((stage='complete')=(feedback IS NOT NULL)),
 CHECK(NOT development_done OR development IS NOT NULL),
 FOREIGN KEY(tenant,person) REFERENCES person(tenant,id),
 FOREIGN KEY(tenant,manager) REFERENCES person(tenant,id)
);
CREATE TABLE talent_event (
 tenant text NOT NULL,review uuid NOT NULL,version int NOT NULL,actor text NOT NULL,action text NOT NULL,
 at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant,review,version),
 FOREIGN KEY(tenant,review) REFERENCES talent_review(tenant,id),
 FOREIGN KEY(tenant,actor) REFERENCES person(tenant,id)
);
CREATE INDEX talent_owner ON talent_review(tenant,person,created DESC);
CREATE INDEX talent_manager ON talent_review(tenant,manager,created DESC);
CREATE INDEX talent_recent ON talent_review(tenant,created DESC,id);
ALTER TABLE talent_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE talent_review FORCE ROW LEVEL SECURITY;
ALTER TABLE talent_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE talent_event FORCE ROW LEVEL SECURITY;
CREATE POLICY only_tenant ON talent_review USING(tenant=nullif(current_setting('arrow.tenant',true),'')) WITH CHECK(tenant=nullif(current_setting('arrow.tenant',true),''));
CREATE POLICY only_tenant ON talent_event USING(tenant=nullif(current_setting('arrow.tenant',true),'')) WITH CHECK(tenant=nullif(current_setting('arrow.tenant',true),''));
GRANT SELECT,INSERT ON talent_review,talent_event TO arrow_app;
GRANT UPDATE(progress,stage,reflection,feedback,development,development_done,version) ON talent_review TO arrow_app;
COMMIT;
