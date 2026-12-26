-- schema.sql: run it with   mysql -u root -p < schema.sql
DROP DATABASE IF EXISTS db_persons;            -- re-running this file resets everything
CREATE DATABASE IF NOT EXISTS db_persons;     -- the database
USE db_persons;                               -- work inside it
CREATE TABLE IF NOT EXISTS person (           -- the table
  id INT AUTO_INCREMENT PRIMARY KEY,          -- unique number, given by MySQL
  nom VARCHAR(50) NOT NULL,
  prenom VARCHAR(50) NOT NULL,
  points INT NOT NULL
);
INSERT INTO person (nom, prenom, points) VALUES ('Benali', 'Sara', 15), ('Haddad', 'Ali', 12);
