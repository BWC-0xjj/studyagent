const { DatabaseSync } = require('node:sqlite')
const path = require('node:path')
const file = process.env.STUDY_DB || path.join(__dirname, '../data/manabi.sqlite')
const db = new DatabaseSync(file)
db.exec('PRAGMA busy_timeout=5000')
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS family_members(kid TEXT PRIMARY KEY,owner TEXT NOT NULL,name TEXT NOT NULL,pin TEXT,grantId TEXT NOT NULL DEFAULT '',epoch TEXT,daily INTEGER NOT NULL DEFAULT 40);
CREATE INDEX IF NOT EXISTS family_owner ON family_members(owner);
CREATE TABLE IF NOT EXISTS family_codes(code TEXT PRIMARY KEY,kid TEXT UNIQUE,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ai_access(kid TEXT PRIMARY KEY,provider TEXT,epoch TEXT);
CREATE TABLE IF NOT EXISTS ai_usage(kid TEXT PRIMARY KEY,day TEXT,count INT);
CREATE TABLE IF NOT EXISTS worksheets(id TEXT PRIMARY KEY,kid TEXT,photo TEXT,expiry INT,preview TEXT);
CREATE TABLE IF NOT EXISTS insights(source TEXT PRIMARY KEY,sheet TEXT,kid TEXT,data TEXT,parent TEXT);
CREATE TABLE IF NOT EXISTS discussions(kid TEXT,target TEXT,source TEXT,data TEXT,PRIMARY KEY(kid,target));
CREATE TABLE IF NOT EXISTS readings(id TEXT PRIMARY KEY,source TEXT,candidate TEXT,confidence INT,extra INT,expiry INT);
CREATE TABLE IF NOT EXISTS supplements(source TEXT PRIMARY KEY,photo TEXT,expiry INT);
CREATE TABLE IF NOT EXISTS preferences(kid TEXT PRIMARY KEY, schoolGrade INT, camera INT DEFAULT 0);
CREATE TABLE IF NOT EXISTS notebook(id TEXT PRIMARY KEY,kid TEXT,room TEXT,photo TEXT,expiry INT,status TEXT,topic INT,question TEXT,answer TEXT,attempts TEXT DEFAULT '[]',created INT);
CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, pass TEXT);
CREATE TABLE IF NOT EXISTS kids(id TEXT PRIMARY KEY,room TEXT,grade INT,draft TEXT,plan TEXT,decision TEXT);
CREATE TABLE IF NOT EXISTS sessions(s TEXT PRIMARY KEY,kid TEXT,role TEXT,room TEXT,expires INT,parent TEXT);
CREATE TABLE IF NOT EXISTS parents(id TEXT PRIMARY KEY,home TEXT UNIQUE NOT NULL,pass TEXT NOT NULL,salt TEXT NOT NULL,recovery TEXT,daily INTEGER NOT NULL DEFAULT 80);
CREATE TABLE IF NOT EXISTS family_usage(owner TEXT,day TEXT,count INTEGER,PRIMARY KEY(owner,day));
CREATE TABLE IF NOT EXISTS ai_scopes(kid TEXT PRIMARY KEY,chat INTEGER,photo INTEGER,voice INTEGER,memory INTEGER);
CREATE TABLE IF NOT EXISTS parent_logins(parent TEXT PRIMARY KEY,client TEXT NOT NULL,subject TEXT NOT NULL,UNIQUE(client,subject));
CREATE TABLE IF NOT EXISTS invites(code TEXT PRIMARY KEY,room TEXT,expires INT);
CREATE TABLE IF NOT EXISTS events(kid TEXT,id TEXT,data TEXT,PRIMARY KEY(kid,id));
CREATE TABLE IF NOT EXISTS pages(kid TEXT,slot INT,data TEXT,expires INT,PRIMARY KEY(kid,slot));`)
const run = (sql, ...a) => db.prepare(sql).run(...a),
  one = (sql, ...a) => db.prepare(sql).get(...a),
  all = (sql, ...a) => db.prepare(sql).all(...a)
module.exports = { db, run, one, all }
