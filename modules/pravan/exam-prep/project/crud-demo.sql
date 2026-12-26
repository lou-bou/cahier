-- crud-demo.sql: the four basic SQL actions (type them one by one in the MySQL client)
USE db_persons;
INSERT INTO person (nom, prenom, points) VALUES ('Benali', 'Sara', 15), ('Haddad', 'Ali', 12);   -- C: create
SELECT * FROM person;                                          -- R: read
UPDATE person SET points = 18 WHERE nom = 'Haddad';            -- U: update
DELETE FROM person WHERE nom = 'Haddad';                       -- D: delete
