import { Router, Request, Response } from "express";
import { GitHubService } from "../services/github.js";
import { CacheService } from "../services/cache.js";
import { ScanRequest, ScanResponse } from "../types/index.js";

const router = Router();
const githubService = new GitHubService();
const cacheService = new CacheService();

router.post("/scan", async (req: Request, res: Response) => {
  try {
    const { repo } = req.body as ScanRequest;

    if (!repo || !repo.match(/^[\w-]+\/[\w-]+$/)) {
      return res.status(400).json({
        error: "Invalid repo format. Expected: owner/repository-name",
      });
    }

    const [owner, repoName] = repo.split("/");

    const issues = await githubService.fetchAllIssues(owner, repoName);
    await cacheService.cacheIssues(repo, issues);

    const response: ScanResponse = {
      repo,
      issues_fetched: issues.length,
      cached_successfully: true,
    };
    res.json(response);
  } catch (error) {
    console.error("Scan error:", error);

    if (error instanceof Error) {
      if (error.message.includes("not found")) {
        return res.status(404).json({ error: "Repository not found" });
      }
      if (error.message.includes("rate limit")) {
        return res
          .status(429)
          .json({ error: "GitHub API rate limit exceeded" });
      }
      return res.status(500).json({ error: error.message });
    }

    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
