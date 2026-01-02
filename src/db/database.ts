import sqlite3 from "sqlite3";
import { open, Database } from "sqlite";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let db: Database | null = null;

export async function getDatabase(): Promise<Database> {
  if (db) return db;

  db = await open({
    filename: path.join(__dirname, "../../issues.db"),
    driver: sqlite3.Database,
  });

  await db.exec(`
    CREATE TABLE if not exists repositories(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repo_name TEXT UNIQUE NOT NULL ,
    last_scanned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    issues_count INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      repo_id INTEGER NOT NULL,
      github_id INTEGER UNIQUE NOT NULL,
      title TEXT NOT NULL,
      body TEXT,
      html_url TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (repo_id) references repositories(id)
      );

      create index if not exists idx_repo_name on repositories(repo_name);
      create index if not exists idx_github_id on issues(repo_id)
    `);
  return db;
}
