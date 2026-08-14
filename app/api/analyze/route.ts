import { NextResponse } from "next/server";
import { addReadme, GitHubApiError, searchRepositories } from "@/lib/github";
import { compareRepositories, extractRequirements } from "@/lib/repo-analysis";

export const maxDuration = 60;

export async function POST(request: Request) {
  let body: { idea?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please send a valid product idea." }, { status: 400 });
  }

  if (typeof body.idea !== "string" || !body.idea.trim()) {
    return NextResponse.json({ error: "Please enter a product idea before analyzing." }, { status: 400 });
  }
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { error: "Phase 3 needs an OPENAI_API_KEY in .env.local." },
      { status: 503 },
    );
  }

  const originalIdea = body.idea.trim().slice(0, 500);

  try {
    const [requirements, search] = await Promise.all([
      extractRequirements(originalIdea),
      searchRepositories(originalIdea),
    ]);

    if (search.repositories.length === 0) {
      return NextResponse.json({
        originalIdea,
        query: search.query,
        requirements,
        analyses: [],
        bestRepositoryId: null,
      });
    }

    const repositories = await Promise.all(search.repositories.slice(0, 3).map(addReadme));
    const comparison = await compareRepositories(originalIdea, requirements, repositories);

    return NextResponse.json({
      originalIdea,
      query: search.query,
      requirements,
      ...comparison,
    });
  } catch (error) {
    if (error instanceof GitHubApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const status = typeof error === "object" && error && "status" in error
      ? Number(error.status) : 502;
    if (status === 429) {
      return NextResponse.json(
        { error: "The OpenAI rate limit was reached. Please wait a moment and try again." },
        { status: 429 },
      );
    }

    console.error("Phase 3 analysis failed", error);
    return NextResponse.json(
      { error: "ForkFirst could not complete the AI analysis. Please try again." },
      { status: 502 },
    );
  }
}
