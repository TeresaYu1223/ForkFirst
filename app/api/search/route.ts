import { NextResponse } from "next/server";
import { GitHubApiError, searchRepositories } from "@/lib/github";

export async function POST(request: Request) {
  let body: { idea?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please send a valid product idea." }, { status: 400 });
  }

  if (typeof body.idea !== "string" || !body.idea.trim()) {
    return NextResponse.json({ error: "Please enter a product idea before searching." }, { status: 400 });
  }

  try {
    return NextResponse.json(await searchRepositories(body.idea.trim().slice(0, 500)));
  } catch (error) {
    if (error instanceof GitHubApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "GitHub search is unavailable right now." }, { status: 502 });
  }
}
