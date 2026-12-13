INSERT INTO tenant VALUES ('atlas','Atlas Group'),('cedar','Cedar Group');
INSERT INTO entity VALUES ('atlas','eg','Atlas Egypt','EG','Africa/Cairo'),('atlas','ae','Atlas Gulf','AE','Asia/Dubai'),('cedar','eg','Cedar Egypt','EG','Africa/Cairo');
INSERT INTO person VALUES
 ('atlas','hr','eg',null,'Mariam Adel','Group HR lead'),
 ('atlas','mgr','eg','hr','Omar Saleh','Operations manager'),
 ('atlas','emp','eg','mgr','Noura Hassan','Operations specialist'),
 ('atlas','uae','ae','hr','Leila Samir','Regional lead'),
 ('cedar','hr','eg',null,'Youssef Kamal','Group HR lead'),
 ('cedar','mgr','eg','hr','Nada Mostafa','Team manager'),
 ('cedar','emp','eg','mgr','Ali Anwar','Analyst');
INSERT INTO membership VALUES
 ('atlas','hr','hr'),('atlas','mgr','manager'),('atlas','emp','employee'),('atlas','uae','manager'),
 ('cedar','hr','hr'),('cedar','mgr','manager'),('cedar','emp','employee');
