import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type { RepositoryWithReadme } from "./github";
import {
  calculateFeatureFit,
  calculateRepoHealth,
  type RequirementAssessment,
} from "./scoring";

const requirementSchema = z.object({
  requirements: z.array(z.object({
    id: z.string(),
    label: z.string(),
    description: z.string(),
    explicit: z.boolean(),
    sourceText: z.string(),
  })),
});

const evidenceSchema = z.object({
  source: z.enum(["description", "topic", "readme"]),
  excerpt: z.string(),
});

const comparisonSchema = z.object({
  repositoryAnalyses: z.array(z.object({
    repositoryId: z.number().int(),
    assessments: z.array(z.object({
      requirementId: z.string(),
      status: z.enum(["covered", "partial", "missing", "unknown"]),
      explanation: z.string(),
      evidence: z.array(evidenceSchema),
    })),
    recommendation: z.object({
      verdict: z.enum(["strong", "promising", "weak", "insufficient_evidence"]),
      summary: z.string(),
      changesNeeded: z.array(z.string()),
    }),
    modificationPlan: z.array(z.object({
      title: z.string(),
      details: z.string(),
      linkedRequirementIds: z.array(z.string()),
    })),
  })),
});

export type Requirement = z.infer<typeof requirementSchema>["requirements"][number];

function client() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

function model() {
  return process.env.OPENAI_MODEL || "gpt-5.6-terra";
}

export async function extractRequirements(originalIdea: string) {
  const response = await client().responses.parse({
    model: model(),
    input: [
      {
        role: "system",
        content: [
          "Extract the concrete product requirements from the user's exact idea.",
          "Preserve audience, collaboration model, platform, workflow, and qualifiers.",
          "Do not turn generic wording into invented features.",
          "Use short stable IDs such as req_1. sourceText must be an exact excerpt from the idea.",
          "Mark explicit false only for a requirement that is strongly implied and explain it neutrally.",
        ].join(" "),
      },
      { role: "user", content: originalIdea },
    ],
    text: { format: zodTextFormat(requirementSchema, "product_requirements") },
  });

  if (!response.output_parsed) {
    throw new Error("The requirement extraction did not return structured data.");
  }

  return response.output_parsed.requirements.map((requirement, index) => ({
    ...requirement,
    id: `req_${index + 1}`,
    sourceText: originalIdea.includes(requirement.sourceText) ? requirement.sourceText : "",
  }));
}

function normalise(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function validateEvidence(
  evidence: RequirementAssessment["evidence"],
  repository: RepositoryWithReadme,
) {
  return evidence.filter((item) => {
    const excerpt = normalise(item.excerpt);
    if (excerpt.length < 3) return false;
    if (item.source === "description") {
      return normalise(repository.description || "").includes(excerpt);
    }
    if (item.source === "topic") {
      return repository.topics.some((topic) => normalise(topic) === excerpt);
    }
    return repository.readme ? normalise(repository.readme).includes(excerpt) : false;
  });
}

function validateAssessments(
  rawAssessments: RequirementAssessment[],
  requirements: Requirement[],
  repository: RepositoryWithReadme,
) {
  const byRequirement = new Map(rawAssessments.map((assessment) => [assessment.requirementId, assessment]));

  return requirements.map((requirement): RequirementAssessment => {
    const raw = byRequirement.get(requirement.id);
    if (!raw) {
      return {
        requirementId: requirement.id,
        status: "unknown",
        explanation: "The model returned no assessment for this requirement.",
        evidence: [],
      };
    }

    const evidence = validateEvidence(raw.evidence, repository);
    if ((raw.status === "covered" || raw.status === "partial") && evidence.length === 0) {
      return {
        requirementId: requirement.id,
        status: "unknown",
        explanation: "Unknown: the claimed support did not include verifiable repository evidence.",
        evidence: [],
      };
    }

    return { ...raw, evidence };
  });
}

export async function compareRepositories(
  originalIdea: string,
  requirements: Requirement[],
  repositories: RepositoryWithReadme[],
) {
  const repositoryContext = repositories.map((repository) => ({
    id: repository.id,
    name: repository.name,
    owner: repository.owner,
    description: repository.description,
    topics: repository.topics,
    primaryLanguage: repository.language,
    stars: repository.stars,
    updatedAt: repository.updatedAt,
    pushedAt: repository.pushedAt,
    license: repository.license,
    url: repository.url,
    readmeAvailable: repository.readmeAvailable,
    readmeTruncated: repository.readmeTruncated,
    readme: repository.readme,
  }));

  const response = await client().responses.parse({
    model: model(),
    input: [
      {
        role: "system",
        content: [
          "Compare every repository with every supplied requirement.",
          "Repository features may be claimed only when supported by its description, an exact topic, or its README.",
          "For covered or partial, provide at least one short exact excerpt and its source.",
          "Use missing only when the supplied evidence makes the gap reasonably clear; otherwise use unknown.",
          "Never use stars, language, activity, or license as feature evidence.",
          "Do not transfer evidence between repositories.",
          "Plans may address only partial, missing, or unknown requirements and must link their requirement IDs.",
        ].join(" "),
      },
      {
        role: "user",
        content: JSON.stringify({ originalIdea, requirements, repositories: repositoryContext }),
      },
    ],
    text: { format: zodTextFormat(comparisonSchema, "repository_fit_comparison") },
  });

  if (!response.output_parsed) {
    throw new Error("The repository comparison did not return structured data.");
  }

  const rawByRepository = new Map(
    response.output_parsed.repositoryAnalyses.map((analysis) => [analysis.repositoryId, analysis]),
  );
  const validRequirementIds = new Set(requirements.map((requirement) => requirement.id));

  const analyses = repositories.map((repository) => {
    const raw = rawByRepository.get(repository.id);
    const assessments = validateAssessments(
      (raw?.assessments || []) as RequirementAssessment[],
      requirements,
      repository,
    );
    const nonCovered = new Set(
      assessments
        .filter((assessment) => assessment.status !== "covered")
        .map((assessment) => assessment.requirementId),
    );
    const modificationPlan = (raw?.modificationPlan || [])
      .map((item) => ({
        ...item,
        linkedRequirementIds: item.linkedRequirementIds.filter(
          (id) => validRequirementIds.has(id) && nonCovered.has(id),
        ),
      }))
      .filter((item) => item.linkedRequirementIds.length > 0);

    return {
      repository,
      assessments,
      ...calculateFeatureFit(assessments, requirements.length),
      repoHealth: calculateRepoHealth(repository),
      recommendation: raw?.recommendation || {
        verdict: "insufficient_evidence" as const,
        summary: "There was not enough structured evidence to assess this repository.",
        changesNeeded: [],
      },
      modificationPlan,
      isBestStartingPoint: false,
    };
  });

  const eligible = [...analyses]
    .filter((analysis) => analysis.featureFit !== null && analysis.featureFit >= 50 && analysis.evidenceCoverage >= 60)
    .sort((first, second) =>
      (second.featureFit || 0) - (first.featureFit || 0)
      || second.repoHealth.score - first.repoHealth.score,
    );
  const hasClearLead = eligible.length === 1
    || (eligible[0].featureFit || 0) - (eligible[1].featureFit || 0) >= 5;
  const bestRepositoryId = eligible.length > 0 && hasClearLead ? eligible[0].repository.id : null;

  return {
    analyses: analyses.map((analysis) => ({
      ...analysis,
      isBestStartingPoint: analysis.repository.id === bestRepositoryId,
    })),
    bestRepositoryId,
  };
}
