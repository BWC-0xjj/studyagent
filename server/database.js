const { DatabaseSync } = require('node:sqlite')
const path = require('node:path')
const db = new DatabaseSync(process.env.STUDY_DB || path.join(__dirname, '../data/study.sqlite'))
db.exec(`PRAGMA journal_mode=WAL;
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
CREATE TABLE IF NOT EXISTS kids(id TEXT PRIMARY KEY,room TEXT,pass TEXT,grade INT,draft TEXT,plan TEXT,decision TEXT);
CREATE TABLE IF NOT EXISTS sessions(s TEXT PRIMARY KEY,kid TEXT,role TEXT,room TEXT,expires INT);
CREATE TABLE IF NOT EXISTS invites(code TEXT PRIMARY KEY,room TEXT,expires INT);
CREATE TABLE IF NOT EXISTS events(kid TEXT,id TEXT,data TEXT,PRIMARY KEY(kid,id));
CREATE TABLE IF NOT EXISTS pages(kid TEXT,slot INT,data TEXT,expires INT,PRIMARY KEY(kid,slot));`)
const run = (sql, ...a) => db.prepare(sql).run(...a),
  one = (sql, ...a) => db.prepare(sql).get(...a),
  all = (sql, ...a) => db.prepare(sql).all(...a)
module.exports = { db, run, one, all }
