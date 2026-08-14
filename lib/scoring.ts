import type { RepositoryWithReadme } from "./github";

export type FitStatus = "covered" | "partial" | "missing" | "unknown";

export type RequirementAssessment = {
  requirementId: string;
  status: FitStatus;
  explanation: string;
  evidence: Array<{
    source: "description" | "topic" | "readme";
    excerpt: string;
  }>;
};

export function calculateFeatureFit(assessments: RequirementAssessment[], totalRequirements: number) {
  const known = assessments.filter((assessment) => assessment.status !== "unknown");
  const points = known.reduce((sum, assessment) => {
    if (assessment.status === "covered") return sum + 1;
    if (assessment.status === "partial") return sum + 0.5;
    return sum;
  }, 0);

  return {
    featureFit: known.length === 0 ? null : Math.round((points / known.length) * 100),
    evidenceCoverage: totalRequirements === 0
      ? 0
      : Math.round((known.length / totalRequirements) * 100),
  };
}

export function calculateRepoHealth(repository: RepositoryWithReadme, now = new Date()) {
  const ageInDays = Math.max(0, (now.getTime() - new Date(repository.pushedAt).getTime()) / 86_400_000);
  const activity = ageInDays <= 90 ? 40 : ageInDays <= 180 ? 30 : ageInDays <= 365 ? 15 : 0;
  const readme = repository.readmeAvailable ? 25 : 0;
  const license = repository.license ? 20 : 0;
  const community = repository.stars >= 1000 ? 15
    : repository.stars >= 100 ? 12
      : repository.stars >= 10 ? 8
        : repository.stars > 0 ? 4 : 0;

  return {
    score: activity + readme + license + community,
    breakdown: { activity, readme, license, community },
  };
}
