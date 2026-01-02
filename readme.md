GitHub Issue Analyzer

A small backend service that:

    Fetches and locally caches open GitHub issues for a repository

    Analyzes the cached issues using a natural-language LLM (Groq)

No UI is required; this is strictly a backend task.
How to Run the Server

1. Prerequisites

   Node.js 18+ installed

   A Groq API key (free to generate)

   Optional: GitHub Personal Access Token (for higher rate limits)

2. Install Dependencies

From the project root:

bash
npm install

3. Environment Variables

Create a .env file in the project root:

bash
cp .env.example .env

Edit .env and set at least:

text
PORT=3000
GROQ_API_KEY=your_groq_api_key_here

# Optional – increases GitHub rate limit:

# GITHUB_TOKEN=your_github_token_here

    GROQ_API_KEY is required for the analyze endpoint.

    GITHUB_TOKEN is optional; without it, GitHub’s anonymous rate limit applies.

4. Start the Server (Development)

bash
npm run dev

You should see logs like:

text
✓ Database initialized
✓ Server running on http://localhost:3000
✓ Health check: http://localhost:3000/health

5. Health Check

bash
curl http://localhost:3000/health

Expected response:

json
{
"status": "ok",
"timestamp": "2026-01-02T13:48:00.000Z"
}

6. Endpoints
   POST /scan

Fetches all open issues from a GitHub repository and caches them locally.

Request:

json
{
"repo": "owner/repository-name"
}

Example:

bash
curl -X POST http://localhost:3000/scan \
 -H "Content-Type: application/json" \
 -d '{"repo": "sindresorhus/ky"}'

Response:

json
{
"repo": "sindresorhus/ky",
"issues_fetched": 12,
"cached_successfully": true
}

Behavior:

    Validates repo format (owner/repo-name)

    Fetches all open issues from the GitHub REST API with pagination

    Filters out pull requests

    Stores issues in a local SQLite database

    Upserts repository metadata (last_scanned_at, issues_count)

POST /analyze

Analyzes cached issues for a repo using a natural-language prompt and an LLM (Groq).

Request:

json
{
"repo": "owner/repository-name",
"prompt": "Find themes across recent issues and recommend what maintainers should fix first"
}

Example:

bash
curl -X POST http://localhost:3000/analyze \
 -H "Content-Type: application/json" \
 -d '{
"repo": "sindresorhus/ky",
"prompt": "What are the main themes in these issues? Summarize the top concerns."
}'

Response:

json
{
"analysis": "Based on the analyzed issues, the main themes are: ..."
}

Behavior:

    Validates that repo and prompt are provided and repo format is correct

    Loads cached issues from the local SQLite database

    Sends a structured prompt to Groq (Llama-based model) with:

        Repo name

        Total open issues

        The N most recent issues (bodies truncated to reduce tokens)

    Returns the LLM’s natural-language analysis

7. Error Handling

The API returns clear errors in JSON:

    400 – Invalid input

        Missing repo or prompt

        Invalid repo format (owner/repository-name expected)

    404 – Not found

        Repository not found in GitHub (for /scan)

        Repository not scanned yet or no cached issues (for /analyze)

    429 – GitHub API rate limit exceeded (when GitHub returns 403 rate limit)

    500 – Internal server error

        Database or other unexpected errors

    502 – LLM service error (if Groq returns a non-successful response)

Why SQLite Was Chosen for Local Storage

The assignment allows three options for caching:

    In-memory storage

    JSON file storage

    SQLite

This implementation uses SQLite as the local caching layer.
Reasons for Choosing SQLite

    Persistence across restarts

        In-memory storage would lose all cached issues whenever the server restarts.

        SQLite stores data in a single issues.db file at the project root, so scans are preserved until explicitly refreshed.

    Zero setup for reviewers

        Unlike a separate Postgres/MySQL server, SQLite requires no additional installation or configuration.

        Reviewers can simply run npm install and npm run dev and the database will be created automatically.

    Simple, inspectable file

        The issues.db file can be opened in any SQLite client to inspect tables (repositories, issues) and verify the cached data visually.

    Relational structure and constraints

        The assignment benefits from a small relational schema:

            repositories table to track each scanned repo (repo_name, last_scanned_at, issues_count)

            issues table linked via repo_id to store individual issues

        Foreign key relationships and unique constraints (github_id) are straightforward in SQLite, and keep data consistent.

    Performance characteristics

        SQLite is optimized for read-heavy workloads and small-to-medium datasets, which matches this use case (caching issues for a few repos).

        Indexes on repo_name and github_id make lookups fast even as the number of issues grows.

    Good trade-off for a take-home

        In-memory storage is easier but not realistic; JSON files can become slow and unwieldy as data grows.

        SQLite sits in the middle: closer to a “real” database but still very easy to run and review.

Production Considerations

For a real production system, a more robust database like PostgreSQL would be a strong candidate because:

    Multiple application instances can share the same data store

    Better handling of concurrent writes and large datasets

    Easier scaling and observability

However, for this assignment, SQLite offers the best balance between realism, simplicity, and reviewer friendliness, which is why it was chosen here.
