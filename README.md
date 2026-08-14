# ForkFirst

An AI-assisted GitHub repository discovery and fit-analysis tool that helps developers find the best open-source starting point for a product idea.

## Overview

Developers often know what they want to build but do not know whether an existing open-source project already provides a useful foundation. Finding one manually means translating a product idea into search terms, reading repository documentation, and comparing incomplete evidence across multiple candidates.

ForkFirst turns that process into a focused workflow. A user enters a natural-language product idea; the application preserves the original text, extracts structured requirements, searches public GitHub repositories, retrieves metadata and README evidence for the strongest candidates, and produces an evidence-backed starting-point analysis. Results keep product fit separate from repository health and include a suggested modification plan where supported by the analysis.

## Demo / Screenshots

Screenshots are not included yet. Add the following images to `docs/images/`; the relative paths below will render them directly on GitHub once the files are present.

### Workflow overview and results

The overview should show the ForkFirst workflow and results, especially the extracted requirements and Best Starting Point.

![ForkFirst workflow, extracted requirements, and Best Starting Point](docs/images/01-overview.png)

### Detailed repository analysis

The detailed view should show Feature Fit, Evidence Coverage, Repo Health, requirement evidence, and the modification plan.

![ForkFirst detailed repository analysis](docs/images/02-analysis.png)

## How It Works

```text
Product idea
  → Requirement extraction
  → GitHub repository search
  → Top candidate selection
  → README and metadata retrieval
  → Evidence-based AI classification
  → Deterministic scoring
  → Recommendation and modification plan
```

ForkFirst uses two AI stages:

1. **Structured requirement extraction** converts the complete product idea into a typed requirement set while retaining the original request.
2. **Repository evidence classification** compares each shortlisted repository with every requirement using its description, topics, and README content.

The application fetches approximately 20 GitHub candidates, ranks and returns five, then retrieves README content and runs AI analysis for the top three. The language model provides structured classifications and explanations; it does **not** calculate Feature Fit, Evidence Coverage, or Repo Health. Those metrics are computed deterministically by application code.

## Evidence-Aware Analysis

Each product requirement receives one of four states:

- **Covered** — repository evidence supports the requirement.
- **Partial** — the repository provides part of the required capability but would need modification.
- **Missing** — the available evidence makes the gap reasonably clear.
- **Unknown** — the supplied repository information is insufficient to reach a supported conclusion.

`Missing` is therefore different from `Unknown`: a missing feature is an evidence-based gap, while an unknown feature cannot be evaluated confidently.

Positive claims are deliberately constrained. Every `Covered` or `Partial` classification must include evidence from the repository description, an exact GitHub topic, or retrieved README text. ForkFirst validates those excerpts against the source data after the AI response. Unsupported positive classifications are downgraded to `Unknown` before scoring or display.

## Scoring

### Feature Fit

Feature Fit is calculated from requirements with known classifications:

```text
Covered = 1.0
Partial = 0.5
Missing = 0
Unknown = excluded from the denominator

Feature Fit = known requirement points / known requirements
```

This score measures supported feature alignment, not repository popularity. When Evidence Coverage is below 60%, the UI shows `Insufficient evidence` instead of prominently presenting a potentially misleading percentage.

### Evidence Coverage

Evidence Coverage measures how much of the full requirement set could be evaluated:

```text
Evidence Coverage = known requirements / all requirements
```

A repository must have at least 60% Evidence Coverage and at least 50% Feature Fit to be eligible for Best Starting Point. If multiple repositories qualify, the leading repository must have at least a five-point Feature Fit advantage; Repo Health is used only as a tie-breaker during ranking.

### Repo Health

Repo Health is an independent 100-point practical-maintenance signal:

| Signal | Maximum points |
| --- | ---: |
| Recent repository activity | 40 |
| README availability | 25 |
| Detected license | 20 |
| Stars/community signal | 15 |

Repo Health does not determine feature relevance. Stars are treated only as a limited community/adoption signal, and repositories are not excluded when GitHub does not detect a license.

## Architecture

```mermaid
flowchart LR
    U[User] --> UI[Next.js UI]
    UI --> API[POST /api/analyze]
    API --> R[OpenAI requirement extraction]
    API --> G[GitHub repository search]
    G --> T[Top three candidates]
    T --> C[Metadata and README retrieval]
    R --> A[OpenAI evidence classification]
    C --> A
    A --> V[Evidence validation]
    V --> S[Deterministic scoring]
    S --> O[Recommendation and results UI]
```

The browser communicates with a single server-side analysis route. API credentials, GitHub requests, README retrieval, OpenAI calls, evidence validation, and scoring remain on the server.

## Tech Stack

- **Next.js 16** — App Router UI and server-side API routes
- **React 19** — interactive client interface
- **TypeScript** — application and API types
- **OpenAI Responses API** — structured requirement extraction and evidence classification
- **GitHub REST API** — public repository search, metadata, topics, and README retrieval
- **Zod** — Structured Output schemas and typed AI responses
- **CSS** — custom responsive visual design without a component framework

## Project Structure

```text
app/page.tsx                 Main input and analysis-results interface
app/api/analyze/route.ts     End-to-end Phase 3 server workflow
app/api/search/route.ts      Standalone GitHub search endpoint
lib/github.ts                Keyword extraction, GitHub search, ranking, and README retrieval
lib/repo-analysis.ts         OpenAI schemas, prompts, classification, and evidence validation
lib/scoring.ts               Deterministic Feature Fit, Evidence Coverage, and Repo Health
```

## Local Setup

### Prerequisites

- Node.js 22.13 or newer
- pnpm
- An OpenAI API key
- A GitHub token is strongly recommended for higher API rate limits

### Installation

```bash
pnpm install
cp .env.example .env.local
```

Add credentials locally without committing them:

```env
OPENAI_API_KEY=
GITHUB_TOKEN=
```

`OPENAI_API_KEY` is required for analysis. `GITHUB_TOKEN` is optional but strongly recommended because each analysis performs repository search and multiple README requests. Environment variables are read only by server-side code and must not use the `NEXT_PUBLIC_` prefix.

Start the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

Run the project checks with:

```bash
pnpm lint
pnpm typecheck
pnpm build
```

## Design Principles

- Preserve the user's original product idea rather than replacing it with search keywords.
- Use AI for structured extraction and classification, validate its evidence, and calculate scores deterministically in application code.
- Distinguish insufficient evidence from confirmed gaps.
- Keep repository health separate from product fit.
- Avoid recommending a winner when evidence is insufficient or the comparison is too close.

## Current Scope / Limitations

ForkFirst is an MVP, not a production-ready service.

- AI analysis and README retrieval are limited to the top three ranked GitHub candidates.
- Feature evidence comes primarily from repository descriptions, topics, and up to 20,000 characters of README content; source code is not analyzed.
- Result quality depends on the accuracy and completeness of repository documentation.
- GitHub search uses deterministic keyword extraction and lightweight server-side ranking.
- The application depends on GitHub and OpenAI APIs and their availability and rate limits.
- There is no authentication, database, saved search history, or user account system.

## License

No license has been added to this repository yet.
