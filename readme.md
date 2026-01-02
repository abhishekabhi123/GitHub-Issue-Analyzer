# GitHub Issue Analyzer with Local Caching + LLM Processing

A backend service that fetches, caches, and analyzes GitHub repository issues using natural language prompts powered by LLM.

## Features

- Fetch and cache all open issues from any GitHub repository
- Analyze cached issues using natural language queries via Groq LLM
- Local SQLite database for persistent caching
- Handles pagination for repositories with many issues
- Comprehensive error handling

## Tech Stack

- **Runtime**: Node.js with TypeScript
- **Framework**: Express
- **Database**: SQLite (via `sqlite` + `sqlite3`)
- **LLM**: Groq API (Llama 3.3 70B model)
- **API**: GitHub REST API

---

## Setup and Installation

### Prerequisites

- Node.js 18+ installed
- Groq API key (free, no credit card required)
- Optional: GitHub Personal Access Token for higher rate limits

### Installation Steps

1. **Clone the repository and navigate to the project:**

```bash
cd github-issue-analyzer
```

2. **Install dependencies:**

```bash
npm install
```

3. **Configure environment variables:**

Create a `.env` file in the root directory:

```bash
cp .env.example .env
```

Edit `.env` and add your API keys:

```env
PORT=3000
GROQ_API_KEY=your_groq_api_key_here
GITHUB_TOKEN=your_github_token_optional
```

**Getting a Groq API Key:**

- Visit https://console.groq.com/playground
- Sign up (no credit card required)
- Navigate to "API Keys" and create a new key

**GitHub Token (Optional):**

- Without token: 60 requests/hour
- With token: 5,000 requests/hour
- Get one at https://github.com/settings/tokens

4. **Run the development server:**

```bash
npm run dev
```

You should see:

```
✓ Database initialized
✓ Server running on http://localhost:3000
✓ Health check: http://localhost:3000/health
```

---

## API Endpoints

### Health Check

**GET /health**

Check if the server is running.

```bash
curl http://localhost:3000/health
```

**Response:**

```json
{
  "status": "ok",
  "timestamp": "2026-01-02T13:48:00.000Z"
}
```

---

### 1. POST /scan

Fetches all open issues from a GitHub repository and caches them locally.

**Request Format:**

```json
{
  "repo": "owner/repository-name"
}
```

**Example:**

```bash
curl -X POST http://localhost:3000/scan \
  -H "Content-Type: application/json" \
  -d '{"repo": "sindresorhus/ky"}'
```

**Response:**

```json
{
  "repo": "sindresorhus/ky",
  "issues_fetched": 12,
  "cached_successfully": true
}
```

**What it does:**

- Validates repo format (must be `owner/repository-name`)
- Fetches all open issues from GitHub REST API
- Handles pagination automatically (GitHub returns max 100 issues per page)
- Filters out pull requests
- Stores issues in local SQLite database
- Updates repository metadata (last scanned time, issue count)

---

### 2. POST /analyze

Analyzes cached issues using a natural language prompt and an LLM.

**Request Format:**

```json
{
  "repo": "owner/repository-name",
  "prompt": "Your natural language question about the issues"
}
```

**Example:**

```bash
curl -X POST http://localhost:3000/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "repo": "sindresorhus/ky",
    "prompt": "What are the main themes in these issues? Summarize the top concerns."
  }'
```

**Response:**

```json
{
  "analysis": "Based on the analyzed issues, the main themes are:\n\n1. Feature requests for additional HTTP methods...\n2. TypeScript type improvements...\n3. Documentation enhancements..."
}
```

**What it does:**

- Validates that both `repo` and `prompt` are provided
- Retrieves cached issues from the local database
- Limits to 50 most recent issues (token management)
- Truncates issue bodies to 300 characters
- Sends structured prompt to Groq LLM
- Returns natural language analysis

---

## Error Handling

The API returns clear error messages with appropriate HTTP status codes:

| Status Code | Description           | Example                                            |
| ----------- | --------------------- | -------------------------------------------------- |
| `400`       | Bad Request           | Invalid repo format, missing required fields       |
| `404`       | Not Found             | Repository not found on GitHub, or not scanned yet |
| `429`       | Rate Limit            | GitHub API rate limit exceeded                     |
| `500`       | Internal Server Error | Database errors, LLM configuration issues          |
| `502`       | Bad Gateway           | Groq API errors                                    |

**Example Error Response:**

```json
{
  "error": "No cached issues found. Please scan the repository first using /scan endpoint"
}
```

---

## Storage Choice: Why SQLite?

The assignment allows three storage options:

1. In-memory storage
2. JSON file storage
3. SQLite

**This implementation uses SQLite.** Here's why:

### Advantages of SQLite

✅ **Persistence across restarts**

- In-memory storage loses all data when the server restarts
- SQLite stores data in a single `issues.db` file that persists

✅ **Zero configuration for reviewers**

- No separate database server needed
- Reviewers can run `npm install && npm run dev` immediately
- Database file is created automatically on first run

✅ **Simple and inspectable**

- Single `issues.db` file can be opened in any SQLite client
- Easy to verify cached data and debug issues

✅ **Relational structure**

- Supports proper foreign key relationships
- Two tables: `repositories` and `issues` with clean schema
- Unique constraints prevent duplicate issues

✅ **Performance**

- Fast for read-heavy workloads (perfect for caching)
- Indexes on `repo_name` and `github_id` for quick lookups
- Handles thousands of issues efficiently

✅ **Transaction safety**

- ACID compliance ensures data consistency
- All-or-nothing inserts (rollback on errors)

### Trade-offs

❌ **Single-writer limitation**

- Not suitable for high-concurrency write scenarios
- Fine for this use case (one scan at a time)

❌ **Not ideal for distributed systems**

- Single file can't be shared across multiple server instances

### Production Consideration

In a real production environment with multiple application instances, I would use **PostgreSQL** because:

- Supports concurrent connections from multiple servers
- Better scalability for large datasets
- Industry-standard for production APIs
- Easier monitoring and backup strategies

However, for this take-home assignment, SQLite provides the **best balance** between:

- Realism (actual database, not in-memory)
- Simplicity (no external dependencies)
- Reviewer experience (zero setup required)

---

## Database Schema

### Table: `repositories`

Stores metadata about scanned repositories.

| Column            | Type                | Description                              |
| ----------------- | ------------------- | ---------------------------------------- |
| `id`              | INTEGER PRIMARY KEY | Auto-incrementing ID                     |
| `repo_name`       | TEXT UNIQUE         | Repository name (e.g., "facebook/react") |
| `last_scanned_at` | DATETIME            | Timestamp of last scan                   |
| `issues_count`    | INTEGER             | Number of cached issues                  |

### Table: `issues`

Stores individual issue data.

| Column       | Type                | Description                      |
| ------------ | ------------------- | -------------------------------- |
| `id`         | INTEGER PRIMARY KEY | Auto-incrementing ID             |
| `repo_id`    | INTEGER             | Foreign key to `repositories.id` |
| `github_id`  | INTEGER UNIQUE      | GitHub's issue ID                |
| `title`      | TEXT                | Issue title                      |
| `body`       | TEXT                | Issue description                |
| `html_url`   | TEXT                | GitHub URL                       |
| `created_at` | TEXT                | ISO timestamp from GitHub        |

**Indexes:**

- `idx_repo_name` on `repositories(repo_name)`
- `idx_github_id` on `issues(github_id)`

---

## Project Structure

```
github-issue-analyzer/
├── src/
│   ├── db/
│   │   └── database.ts       # SQLite setup and schema
│   ├── routes/
│   │   ├── scan.ts          # POST /scan endpoint
│   │   └── analyze.ts       # POST /analyze endpoint
│   ├── services/
│   │   ├── github.ts        # GitHub API client with pagination
│   │   ├── cache.ts         # Database operations
│   │   └── llm.ts           # Groq LLM integration
│   ├── types/
│   │   └── index.ts         # TypeScript interfaces
│   └── index.ts             # Express app entry point
├── issues.db                # SQLite database (auto-generated)
├── package.json
├── tsconfig.json
├── .env                     # Environment variables (not committed)
├── .env.example             # Environment template
├── .gitignore
└── README.md
```

---

## Building for Production

1. **Compile TypeScript:**

```bash
npm run build
```

This creates a `dist/` folder with compiled JavaScript.

2. **Start production server:**

```bash
npm start
```

The server runs the compiled code from `dist/index.js`.

---

## Design Decisions

### Pagination Handling

GitHub's API returns a maximum of 100 issues per page. The service automatically:

- Fetches all pages in a loop
- Stops when an empty page is returned
- Accumulates all issues before caching

Example: A repo with 847 issues requires 9 API calls (8 pages of 100 + 1 page of 47).

### Token Limit Management

Groq's Llama model has a large context window, but we implement conservative limits:

- Maximum 50 most recent issues per analysis
- Issue bodies truncated to 300 characters
- Total prompt typically stays under 10k tokens

These limits are configurable in `src/services/llm.ts`.

### Error Recovery

- Database operations use transactions (atomic commits/rollbacks)
- GitHub rate limits are detected and returned with 429 status
- LLM errors are caught and returned with descriptive messages
- Invalid input is validated before processing

---

## Testing Examples

### Test with a Small Repository

```bash
# Scan a repo with ~10 issues
curl -X POST http://localhost:3000/scan \
  -H "Content-Type: application/json" \
  -d '{"repo": "sindresorhus/ky"}'

# Analyze it
curl -X POST http://localhost:3000/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "repo": "sindresorhus/ky",
    "prompt": "Summarize the main themes of open issues"
  }'
```

### Test with a Large Repository

```bash
# Scan a repo with 800+ issues (tests pagination)
curl -X POST http://localhost:3000/scan \
  -H "Content-Type: application/json" \
  -d '{"repo": "facebook/react"}'

# Analyze with a specific question
curl -X POST http://localhost:3000/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "repo": "facebook/react",
    "prompt": "What are the most common bug reports? What should maintainers prioritize?"
  }'
```

### Test Error Cases

```bash
# Invalid repo format (400 error)
curl -X POST http://localhost:3000/scan \
  -H "Content-Type: application/json" \
  -d '{"repo": "invalid-format"}'

# Repo not found (404 error)
curl -X POST http://localhost:3000/scan \
  -H "Content-Type: application/json" \
  -d '{"repo": "nonexistent/repository-12345"}'

# Analyze without scanning first (404 error)
curl -X POST http://localhost:3000/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "repo": "unscanned/repo",
    "prompt": "What are the issues?"
  }'
```

---

## AI Prompts Used During Development

## AI Prompts Used During Development

Below is a non-exhaustive list of prompts used while building this project, grouped by purpose as requested in the assignment.

### 1. Prompts sent to AI coding tools for help

- “Create an Express + TypeScript backend project structure with routes, services, and a database layer for a GitHub issue analyzer.”
- “Generate a TypeScript SQLite schema for storing GitHub repositories and their issues, with a one-to-many relationship.”
- “Write a TypeScript function to fetch all open GitHub issues from the REST API, with pagination support and error handling.”
- “Show how to filter pull requests out of the GitHub issues API response in TypeScript.”
- “Implement a cache layer that stores issues in SQLite and replaces old issues on every new scan, using transactions.”

### 2. Prompts used to design the code, fix errors, or generate logic

- “Design a clean separation between routes, services, and database modules for a small backend service.”
- “How should I structure a transaction in SQLite with Node.js so that I can roll back if any insert fails?”
- “Fix this TypeScript error: ‘Type X is not assignable to type Y’ in an Express route handler that uses a typed request body.”
- “I’m getting ‘GROQ_API_KEY is not configured’ even though it’s in my .env file – help me debug the environment variable loading.”
- “What is the best way to implement GitHub pagination so that I continue fetching pages until there are no more issues?”
- “Explain the difference between offset-based and cursor-based pagination and when to use each in API design.”
- “Help me structure error handling so that GitHub rate limit errors return 429 and LLM failures return a different status code.”

### 3. Prompts used for constructing the final LLM request inside `/analyze`

- “Design a prompt template that summarizes GitHub issues and then applies a user’s natural-language request on top of them.”
- “Given a list of GitHub issues (id, title, body, created_at, url), generate a concise but detailed analysis of themes and priorities.”
- “How can I safely include up to 50 issues in a single LLM prompt without exceeding typical token limits?”
- “Write an LLM prompt that includes repository name, total issue count, and a subset of issues, then asks the model to recommend what maintainers should fix first.”
- “Suggest a good system prompt for an assistant that analyzes GitHub issues and produces actionable recommendations for maintainers.”

These prompts reflect the actual workflow: using AI tools to scaffold the project, refine architecture and error handling, and shape the final LLM request used by the `/analyze` endpoint.

### Initial Setup

- "Create Express TypeScript project structure with routes, services, and database layers"
- "Generate SQLite schema for storing GitHub repository issues with foreign key relationships"
- "Setup tsconfig.json for ES modules with strict TypeScript configuration"

### GitHub Integration

- "Write TypeScript function to fetch all GitHub issues with pagination handling"
- "Add GitHub API rate limit detection and error handling for 403 responses"
- "Filter out pull requests from GitHub issues API response"
- "Implement proper pagination loop that handles repositories with 1000+ issues"

### Database Layer

- "Implement SQLite upsert pattern for repositories with transaction safety"
- "Write bulk insert with prepared statements for GitHub issues in SQLite"
- "Add database indexes for repo_name and github_id lookups"
- "Handle foreign key constraints between repositories and issues tables"

### LLM Integration

- "Create Groq API client for analyzing GitHub issues with system and user prompts"
- "Design prompt template that summarizes issues and includes user query"
- "Handle Groq API errors including rate limits and token overflow"
- "Implement issue truncation strategy to fit within Llama context window"
- "Use Llama 3.3 70B model for fast and accurate analysis"

### Error Handling

- "Add Express error handling middleware with proper HTTP status codes"
- "Validate repo format using regex for owner/repository-name pattern"
- "Return user-friendly error messages for common failure cases"
- "Implement try-catch blocks with specific error type detection"

### Documentation

- "Write comprehensive README with setup instructions, API examples, and design decisions"
- "Document storage choice rationale comparing SQLite vs JSON vs in-memory"
- "Create .env.example with all required environment variables"
- "Add testing examples with curl commands for different scenarios"

---

## License

MIT

---

**Submission Details:**

- **Completion Time**: ~8 hours
- **AI Tools Used**: Perplexity AI (Claude 3.5 Sonnet)
- **Submitted**: January 2, 2026
