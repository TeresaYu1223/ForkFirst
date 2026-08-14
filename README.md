# ForkFirst

ForkFirst helps makers find and evaluate an open-source starting point before building a product from scratch.

Phase 3 preserves the user's original idea, extracts structured requirements with OpenAI, searches GitHub, reads the top three candidate READMEs, and produces evidence-backed Feature Fit and Repo Health results.

## Run locally

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Copy `.env.example` to `.env.local` and add:

   ```text
   OPENAI_API_KEY=your_openai_api_key
   GITHUB_TOKEN=your_github_token
   ```

   `OPENAI_MODEL` is optional and defaults to `gpt-5.6-terra`. A GitHub token is strongly recommended because each analysis searches repositories and retrieves three READMEs.

3. Start the development server:

   ```bash
   pnpm dev
   ```

4. Open `http://localhost:3000` and enter a detailed product idea.

All API keys are read only by server-side routes. Do not prefix them with `NEXT_PUBLIC_`.

## Validation

```bash
pnpm lint
pnpm typecheck
pnpm build
```
