import { getDatabase } from "../db/database.js";
import { GitIssue } from "../types/index.js";

export class CacheService {
  async cacheIssues(repoName: string, issues: GitIssue[]): Promise<void> {
    const db = await getDatabase();
    await db.run("BEGIN TRANSACTION");

    try {
      const repoResult = await db.run(
        `INSERT INTO repositories (repo_name, last_scanned_at, issues_count) 
         VALUES (?, datetime('now'), ?)
         ON CONFLICT(repo_name) 
         DO UPDATE SET last_scanned_at = datetime('now'), issues_count = ?`,
        [repoName, issues.length, issues.length]
      );

      const repoId =
        repoResult.lastID ||
        (
          await db.get("SELECT id FROM repositories WHERE repo_name = ?", [
            repoName,
          ])
        )?.id;

      await db.run("DELETE FROM issues WHERE repo_id = ?", [repoId]);

      const stmt = await db.prepare(
        `INSERT INTO issues (repo_id, github_id, title, body, html_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      );

      for (const issue of issues) {
        await stmt.run(
          repoId,
          issue.id,
          issue.title,
          issue.body,
          issue.html_url,
          issue.created_at
        );
      }
      await stmt.finalize();
      await db.run("COMMIT");
    } catch (error) {
      await db.run("ROLLBACK");
      throw error;
    }
  }

  async getCachedIssues(repoName: string): Promise<GitIssue[] | null> {
    const db = await getDatabase();

    const repo = await db.get(
      "SELECT id FROM repositories WHERE repo_name = ?",
      [repoName]
    );

    if (!repo) return null;

    const issues = await db.all<GitIssue[]>(
      `SELECT github_id as id, title, body, html_url, created_at 
       FROM issues 
       WHERE repo_id = ? 
       ORDER BY created_at DESC`,
      [repo.id]
    );

    return issues;
  }
}
