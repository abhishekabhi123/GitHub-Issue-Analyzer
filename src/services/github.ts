import { GitIssue } from "../types/index.js";

export class GitHubService {
  private baseUrl = "https://api.github.com";
  private token = process.env.GITHUB_TOKEN;

  async fetchAllIssues(owner: string, repo: string): Promise<GitIssue[]> {
    const issues: GitIssue[] = [];
    let page = 1;
    const perPage = 100;

    while (true) {
      const url = `${this.baseUrl}/repos/${owner}/${repo}/issues?state=open&per_page=${perPage}&page=${page}`;

      const headers: Record<string, string> = {
        "User-Agent": "github-issue-analyzer",
        Accept: "application/vnd.github+json",
      };
      if (this.token) {
        headers["Authorization"] = `Bearer ${this.token}`;
      }
      const response = await fetch(url, { headers });

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Repository not found");
        }
        if (response.status === 403) {
          throw new Error("GitHub API rate limit exceeded");
        }
        throw new Error(`GitHub API error: ${response.status}`);
      }

      const batch = (await response.json()) as GitIssue[];

      const actualIssues = batch.filter((issue) => !("pull-request" in issue));
      if (actualIssues.length === 0) break;
      issues.push(...actualIssues);
      if (batch.length < actualIssues.length) break;
      page++;
    }
    return issues;
  }
}
