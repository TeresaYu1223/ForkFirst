"use client";

import { FormEvent, useRef, useState } from "react";

type Requirement = {
  id: string;
  label: string;
  description: string;
  explicit: boolean;
  sourceText: string;
};

type Assessment = {
  requirementId: string;
  status: "covered" | "partial" | "missing" | "unknown";
  explanation: string;
  evidence: Array<{ source: "description" | "topic" | "readme"; excerpt: string }>;
};

type Analysis = {
  repository: {
    id: number;
    name: string;
    owner: string;
    description: string | null;
    stars: number;
    language: string | null;
    updatedAt: string;
    url: string;
    topics: string[];
    license: string | null;
    readmeAvailable: boolean;
    readmeTruncated: boolean;
  };
  assessments: Assessment[];
  featureFit: number | null;
  evidenceCoverage: number;
  repoHealth: {
    score: number;
    breakdown: { activity: number; readme: number; license: number; community: number };
  };
  recommendation: {
    verdict: "strong" | "promising" | "weak" | "insufficient_evidence";
    summary: string;
    changesNeeded: string[];
  };
  modificationPlan: Array<{
    title: string;
    details: string;
    linkedRequirementIds: string[];
  }>;
  isBestStartingPoint: boolean;
};

type AnalysisResponse = {
  originalIdea: string;
  query: string;
  requirements: Requirement[];
  analyses: Analysis[];
  bestRepositoryId: number | null;
};

type SearchStatus = "idle" | "loading" | "success" | "error";

const examples = [
  "A habit tracker for couples with shared goals, streaks, and reminders",
  "A personal finance dashboard that tracks spending and savings goals",
  "A customer feedback board with voting and a public roadmap",
];

const languageColors: Record<string, string> = {
  TypeScript: "#3178c6", JavaScript: "#f1e05a", Python: "#3572a5", Go: "#00add8",
  Rust: "#dea584", Ruby: "#701516", Java: "#b07219", PHP: "#4f5d95",
  Swift: "#f05138", Kotlin: "#a97bff",
};

function formatStars(stars: number) {
  return new Intl.NumberFormat("en", {
    notation: stars >= 1000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(stars);
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" })
    .format(new Date(date));
}

function titleCase(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function Home() {
  const [idea, setIdea] = useState("");
  const [submittedIdea, setSubmittedIdea] = useState("");
  const [data, setData] = useState<AnalysisResponse | null>(null);
  const [status, setStatus] = useState<SearchStatus>("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const resultsRef = useRef<HTMLElement>(null);

  async function submitIdea(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedIdea = idea.trim();
    if (!trimmedIdea || status === "loading") return;

    setSubmittedIdea(trimmedIdea);
    setData(null);
    setErrorMessage("");
    setStatus("loading");
    window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea: trimmedIdea }),
      });
      const responseData = await response.json();
      if (!response.ok) throw new Error(responseData.error || "Repo analysis is unavailable right now.");
      setData(responseData);
      setStatus("success");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Repo analysis is unavailable right now.");
      setStatus("error");
    }
  }

  function resetSearch() {
    setSubmittedIdea("");
    setData(null);
    setStatus("idle");
    setErrorMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const requirementsById = new Map(data?.requirements.map((requirement) => [requirement.id, requirement]) || []);
  const bestAnalysis = data?.analyses.find((analysis) => analysis.isBestStartingPoint);

  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="ForkFirst home">
          <span className="brand-mark" aria-hidden="true">⑂</span> ForkFirst
        </a>
        <span className="phase-badge">Live · GitHub + AI</span>
      </header>

      <section className="hero" id="top">
        <div className="eyebrow"><span /> Build less. Ship sooner.</div>
        <h1>Before you build it,<br /><em>find the fork.</em></h1>
        <p className="hero-copy">
          Describe your product idea. ForkFirst searches GitHub, checks repository evidence,
          and recommends a practical open-source starting point.
        </p>

        <form className="idea-form" onSubmit={submitIdea}>
          <label htmlFor="product-idea">What do you want to build?</label>
          <textarea
            id="product-idea"
            value={idea}
            onChange={(event) => setIdea(event.target.value)}
            maxLength={500}
            placeholder="e.g. A habit tracker for couples with shared goals, streaks, and reminders..."
            rows={4}
          />
          <div className="form-footer">
            <span>{idea.length}/500</span>
            <button type="submit" disabled={!idea.trim() || status === "loading"}>
              {status === "loading" ? "Analyzing repositories…" : "Find my best starting point"}
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </form>

        <div className="examples" aria-label="Example product ideas">
          <span>Try an example</span>
          <div className="example-list">
            {examples.map((example) => (
              <button key={example} type="button" onClick={() => setIdea(example)}>{example}</button>
            ))}
          </div>
        </div>
      </section>

      <section className="how-it-works" aria-label="How ForkFirst works">
        <div><strong>01</strong><span>Extract requirements</span></div><i aria-hidden="true">→</i>
        <div><strong>02</strong><span>Read top repositories</span></div><i aria-hidden="true">→</i>
        <div><strong>03</strong><span>Compare evidence</span></div>
      </section>

      {status !== "idle" && (
        <section className="results" ref={resultsRef} aria-live="polite">
          <div className="results-heading">
            <div>
              <div className="eyebrow"><span /> Live AI repo fit analysis</div>
              <h2>Your best starting points</h2>
              <p>
                {status === "loading" && `Preserving and analyzing every detail in “${submittedIdea}”`}
                {status === "success" && `${data?.analyses.length || 0} top GitHub repositories analyzed for “${submittedIdea}”`}
                {status === "error" && `We couldn’t analyze “${submittedIdea}”`}
              </p>
            </div>
            <button type="button" onClick={resetSearch}>Start over</button>
          </div>

          {status === "loading" && (
            <div className="state-card loading-state">
              <span className="loader" aria-hidden="true" />
              <div><h3>Comparing repository evidence</h3><p>Extracting requirements, searching GitHub, and reading the top three READMEs…</p></div>
            </div>
          )}

          {status === "error" && (
            <div className="state-card error-state">
              <span aria-hidden="true">!</span><div><h3>Analysis unavailable</h3><p>{errorMessage}</p></div>
            </div>
          )}

          {status === "success" && data && (
            <>
              <section className="requirements-panel">
                <div>
                  <span className="section-kicker">Original idea preserved</span>
                  <p className="original-idea">“{data.originalIdea}”</p>
                </div>
                <div>
                  <span className="section-kicker">Extracted requirements</span>
                  <div className="requirement-chips">
                    {data.requirements.map((requirement) => (
                      <span key={requirement.id} title={requirement.description}>{requirement.label}</span>
                    ))}
                  </div>
                </div>
              </section>

              {bestAnalysis && (
                <section className="best-banner">
                  <span className="best-icon" aria-hidden="true">★</span>
                  <div>
                    <span>Best starting point</span>
                    <h3>{bestAnalysis.repository.owner}/{bestAnalysis.repository.name}</h3>
                    <p>{bestAnalysis.recommendation.summary}</p>
                  </div>
                  <a href={bestAnalysis.repository.url} target="_blank" rel="noreferrer">View repository ↗</a>
                </section>
              )}

              {!bestAnalysis && data.analyses.length > 0 && (
                <div className="confidence-note">
                  No single best starting point yet—the available evidence or score difference is not strong enough for a confident winner.
                </div>
              )}

              {data.analyses.length === 0 ? (
                <div className="state-card empty-state">
                  <span aria-hidden="true">⌕</span>
                  <div><h3>No repositories found</h3><p>Try a shorter idea with concrete product terms.</p></div>
                </div>
              ) : (
                <>
                  <p className="query-note">GitHub query: <code>{data.query}</code> · AI analyzed the top 3 candidates</p>
                  <div className="analysis-list">
                    {data.analyses.map((analysis, index) => {
                      const repo = analysis.repository;
                      const evaluatedRequirements = analysis.assessments.filter(
                        (assessment) => assessment.status !== "unknown",
                      ).length;
                      const hasEnoughEvidence = analysis.evidenceCoverage >= 60;
                      return (
                        <article className={`analysis-card${analysis.isBestStartingPoint ? " recommended" : ""}`} key={repo.id}>
                          <div className="repo-header">
                            <div className="repo-index" aria-hidden="true">{String(index + 1).padStart(2, "0")}</div>
                            <div className="repo-title">
                              <p className="owner">{repo.owner} /</p><h3>{repo.name}</h3>
                              <p className="description">{repo.description || "No description provided."}</p>
                              <div className="repo-meta">
                                <span>★ {formatStars(repo.stars)}</span>
                                <span><i style={{ background: languageColors[repo.language || ""] || "#9ca39b" }} />{repo.language || "Language unknown"}</span>
                                <span>Updated {formatDate(repo.updatedAt)}</span>
                                <span>{repo.license || "License unknown"}</span>
                                <span>{repo.readmeAvailable ? "README available" : "README unavailable"}</span>
                              </div>
                            </div>
                            <a href={repo.url} target="_blank" rel="noreferrer">View on GitHub ↗</a>
                          </div>

                          <div className="score-grid">
                            <div className="score-block feature-score">
                              <span>Feature Fit</span>
                              <strong className={!hasEnoughEvidence ? "insufficient-score" : undefined}>
                                {hasEnoughEvidence && analysis.featureFit !== null
                                  ? `${analysis.featureFit}%`
                                  : "Insufficient evidence"}
                              </strong>
                              <p>
                                {!hasEnoughEvidence
                                  ? `Only ${evaluatedRequirements} of ${data.requirements.length} requirements could be evaluated. `
                                  : "Known requirements only · "}
                                {analysis.evidenceCoverage}% evidence coverage
                              </p>
                            </div>
                            <div className="score-block health-score">
                              <span>Repo Health</span><strong>{analysis.repoHealth.score}/100</strong>
                              <div className="health-breakdown">
                                <span>Activity {analysis.repoHealth.breakdown.activity}/40</span>
                                <span>README {analysis.repoHealth.breakdown.readme}/25</span>
                                <span>License {analysis.repoHealth.breakdown.license}/20</span>
                                <span>Community {analysis.repoHealth.breakdown.community}/15</span>
                              </div>
                            </div>
                          </div>

                          <div className="fit-details">
                            <h4>Requirement-by-requirement evidence</h4>
                            <div className="assessment-list">
                              {analysis.assessments.map((assessment) => {
                                const requirement = requirementsById.get(assessment.requirementId);
                                return (
                                  <details key={assessment.requirementId} className={`assessment ${assessment.status}`}>
                                    <summary><span className="status-dot" />{requirement?.label || assessment.requirementId}<b>{titleCase(assessment.status)}</b></summary>
                                    <p>{assessment.explanation}</p>
                                    {assessment.evidence.map((evidence, evidenceIndex) => (
                                      <blockquote key={`${evidence.source}-${evidenceIndex}`}>
                                        <span>{evidence.source}</span> “{evidence.excerpt}”
                                      </blockquote>
                                    ))}
                                  </details>
                                );
                              })}
                            </div>
                          </div>

                          <div className="recommendation-grid">
                            <div>
                              <span className="section-kicker">Recommendation · {titleCase(analysis.recommendation.verdict)}</span>
                              <p>{analysis.recommendation.summary}</p>
                              {analysis.recommendation.changesNeeded.length > 0 && (
                                <ul>{analysis.recommendation.changesNeeded.map((change) => <li key={change}>{change}</li>)}</ul>
                              )}
                            </div>
                            <div>
                              <span className="section-kicker">Initial modification plan</span>
                              {analysis.modificationPlan.length > 0 ? (
                                <ol>{analysis.modificationPlan.map((step) => <li key={step.title}><strong>{step.title}</strong><span>{step.details}</span></li>)}</ol>
                              ) : <p>No evidence-backed changes were generated.</p>}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </section>
      )}

      <footer><span>⑂ ForkFirst</span><p>Live GitHub data · Evidence-backed AI analysis</p></footer>
    </main>
  );
}
