const STOP_WORDS = new Set([
  "a", "an", "and", "app", "application", "build", "create", "for", "from",
  "i", "in", "is", "it", "lightweight", "make", "modern", "my", "new", "of",
  "on", "product", "simple", "small", "that", "the", "to", "tool", "want", "we",
  "with", "would",
]);

type GitHubRepository = {
  id: number;
  name: string;
  owner: { login: string };
  description: string | null;
  stargazers_count: number;
  language: string | null;
  updated_at: string;
  pushed_at: string;
  html_url: string;
  topics?: string[];
  license: { name: string; spdx_id: string } | null;
  archived: boolean;
  fork: boolean;
  private: boolean;
};

type GitHubSearchResponse = {
  items?: GitHubRepository[];
  message?: string;
};

export type Repository = {
  id: number;
  name: string;
  owner: string;
  description: string | null;
  stars: number;
  language: string | null;
  updatedAt: string;
  pushedAt: string;
  url: string;
  topics: string[];
  license: string | null;
};

export type RepositoryWithReadme = Repository & {
  readmeAvailable: boolean;
  readme: string | null;
  readmeTruncated: boolean;
};

export class GitHubApiError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

function githubHeaders(accept = "application/vnd.github+json") {
  const headers: HeadersInit = {
    Accept: accept,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "ForkFirst-MVP",
  };

  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  return headers;
}

export function extractSearchKeywords(idea: string) {
  const normalizedIdea = idea.toLowerCase();
  const coreDescription = normalizedIdea.split(/\b(?:for|that|with|who|where)\b/)[0];
  const source = coreDescription.trim().split(/\s+/).length >= 2 ? coreDescription : normalizedIdea;
  const words = source
    .replace(/[^a-z0-9+#.-]/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/^[.-]+|[.-]+$/g, ""))
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));

  return [...new Set(words)].slice(0, 4);
}

function rankRepository(repo: GitHubRepository, keywords: string[]) {
  const normalize = (value: string) => value.toLowerCase().replace(/[-_]/g, " ");
  const name = normalize(repo.name);
  const description = normalize(repo.description || "");
  const topics = normalize((repo.topics || []).join(" "));
  const phrase = keywords.join(" ");

  let relevance = 0;
  for (const keyword of keywords) {
    if (name.includes(keyword)) relevance += 4;
    if (topics.includes(keyword)) relevance += 3;
    if (description.includes(keyword)) relevance += 2;
  }
  if (name.includes(phrase)) relevance += 10;
  if (topics.includes(phrase)) relevance += 8;
  if (description.includes(phrase)) relevance += 6;

  return relevance + Math.min(Math.log10(repo.stargazers_count + 1), 5);
}

async function githubError(response: Response, fallback: string) {
  const data = (await response.json().catch(() => ({}))) as GitHubSearchResponse;
  const remaining = response.headers.get("x-ratelimit-remaining");

  if (response.status === 403 || response.status === 429) {
    const reset = response.headers.get("x-ratelimit-reset");
    const resetTime = reset
      ? new Date(Number(reset) * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : null;
    const message = remaining === "0"
      ? `GitHub’s API limit has been reached${resetTime ? `. Try again after ${resetTime}` : ""}. Add a GITHUB_TOKEN for a higher limit.`
      : "GitHub temporarily limited this request. Please wait a moment and try again.";
    return new GitHubApiError(message, 429);
  }

  return new GitHubApiError(data.message || fallback, response.status >= 500 ? 502 : response.status);
}

export async function searchRepositories(idea: string) {
  const keywords = extractSearchKeywords(idea);
  if (keywords.length === 0) {
    throw new GitHubApiError("Please include a few concrete product keywords in your idea.", 400);
  }

  const query = `${keywords.join(" ")} in:name,description,topics is:public archived:false fork:false`;
  const url = new URL("https://api.github.com/search/repositories");
  url.searchParams.set("q", query);
  url.searchParams.set("per_page", "20");

  let response: Response;
  try {
    response = await fetch(url, { headers: githubHeaders(), cache: "no-store" });
  } catch {
    throw new GitHubApiError("ForkFirst could not reach GitHub. Check your connection and try again.");
  }

  if (!response.ok) {
    throw await githubError(response, "GitHub could not complete the repository search.");
  }

  const data = (await response.json()) as GitHubSearchResponse;
  const repositories = (data.items || [])
    .filter((repo) => !repo.archived && !repo.fork && !repo.private)
    .sort((first, second) => rankRepository(second, keywords) - rankRepository(first, keywords))
    .slice(0, 5)
    .map((repo): Repository => ({
      id: repo.id,
      name: repo.name,
      owner: repo.owner.login,
      description: repo.description,
      stars: repo.stargazers_count,
      language: repo.language,
      updatedAt: repo.updated_at,
      pushedAt: repo.pushed_at,
      url: repo.html_url,
      topics: repo.topics || [],
      license: repo.license?.spdx_id || repo.license?.name || null,
    }));

  return { query, repositories };
}

export async function addReadme(repository: Repository): Promise<RepositoryWithReadme> {
  const url = `https://api.github.com/repos/${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.name)}/readme`;
  let response: Response;

  try {
    response = await fetch(url, {
      headers: githubHeaders("application/vnd.github.raw+json"),
      cache: "no-store",
    });
  } catch {
    return { ...repository, readmeAvailable: false, readme: null, readmeTruncated: false };
  }

  if (response.status === 404) {
    return { ...repository, readmeAvailable: false, readme: null, readmeTruncated: false };
  }
  if (!response.ok) {
    throw await githubError(response, `GitHub could not retrieve the README for ${repository.owner}/${repository.name}.`);
  }

  const rawReadme = await response.text();
  const maxCharacters = 20_000;
  return {
    ...repository,
    readmeAvailable: true,
    readme: rawReadme.slice(0, maxCharacters),
    readmeTruncated: rawReadme.length > maxCharacters,
  };
}
