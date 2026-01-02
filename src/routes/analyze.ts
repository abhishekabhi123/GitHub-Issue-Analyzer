import { Router, Request, Response } from "express";
import { CacheService } from "../services/cache.js";
import { LlmService } from "../services/llm.js";
import { AnalyzeRequest, AnalyzeResponse } from "../types/index.js";

const router = Router();
const cacheService = new CacheService();
const llmService = new LlmService();

router.post("/analyze", async (req: Request, res: Response) => {
  try {
    const { repo, prompt } = req.body as AnalyzeRequest;
    if (!repo || !prompt) {
      return res.status(400).json({
        error: "Both repo and prompt are required",
      });
    }
    if (!repo.match(/^[\w-]+\/[\w-]+$/)) {
      return res.status(400).json({
        error: "Invalid repo format. Expected: owner/repository-name",
      });
    }
    const issues = await cacheService.getCachedIssues(repo);

    if (!issues || issues.length === 0) {
      return res.status(404).json({
        error:
          "No cached issues found. Please scan the repository first using /scan endpoint",
      });
    }

    const analysis = await llmService.analyzeIssues(repo, issues, prompt);

    const response: AnalyzeResponse = {
      analysis,
    };
    res.json(response);
  } catch (error) {
    console.error("Analyze error:", error);
    console.error(
      "Full error details:",
      error instanceof Error ? error.stack : error
    );

    if (error instanceof Error) {
      // Don't mask the real error - return it directly
      return res.status(500).json({ error: error.message });
    }

    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
