import { GitIssue } from "../types/index.js";

export class LlmService {
  private apiUrl = "https://api.groq.com/openai/v1/chat/completions";

  async analyzeIssues(
    repo: string,
    issues: GitIssue[],
    userPrompt: string
  ): Promise<string> {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      throw new Error("GROQ_API_KEY is not configured");
    }
    const maxIssues = 50;
    const limitedIssues = issues.slice(0, maxIssues);

    const issuesText = limitedIssues
      .map((issue, i) => {
        const bodyPreview = issue.body?.substring(0, 300) || "No description";
        return `${i + 1}. [#${issue.id}] ${issue.title}
   Created: ${issue.created_at}
   Body: ${bodyPreview}${issue.body && issue.body.length > 300 ? "..." : ""}
   URL: ${issue.html_url}`;
      })
      .join("\n\n");

    const systemPrompt = `You are a helpful assistant analyzing GitHub repository issues. Provide clear, actionable insights based on the issues provided.`;

    const userMessage = `Repository: ${repo}
Total open issues: ${issues.length}
Analyzing: ${limitedIssues.length} most recent issues

${issuesText}

User request: ${userPrompt}`;

    const response = await fetch(this.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ],
        temperature: 0.7,
        max_tokens: 1000,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        `Groq API error: ${response.status} - ${JSON.stringify(errorData)}`
      );
    }

    const data = await response.json();
    return data.choices[0]?.message?.content || "No analysis generated";
  }
}
