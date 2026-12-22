export interface JobProfile {
  role: string;
  location: string;
  skills: string;
}

export interface JobMatch {
  score: number | null;
  matchedSkills: string[];
  missingSkills: string[];
}

export interface JobForMatching {
  title: string;
  location: string;
  description: string;
}

const STOP_WORDS = new Set([
  'and', 'are', 'for', 'from', 'have', 'into', 'our', 'the', 'their', 'this',
  'with', 'you', 'your', 'years', 'year', 'work', 'working', 'experience',
  'engineer', 'engineering', 'developer', 'development', 'role', 'team',
]);

function terms(value: string): string[] {
  return [...new Set(
    (value.toLowerCase().match(/[a-z0-9+#.]+/g) || [])
      .filter((term) => term.length > 1 && !STOP_WORDS.has(term))
  )];
}

function containsTerm(text: string, term: string): boolean {
  const escapedTerm = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escapedTerm}($|[^a-z0-9])`, 'i').test(text);
}

export function getJobMatch(job: JobForMatching, profile: JobProfile): JobMatch {
  const roleTerms = terms(profile.role);
  const skillTerms = terms(profile.skills);
  const hasLocation = profile.location.trim().length > 0;
  const hasCriteria = roleTerms.length > 0 || skillTerms.length > 0 || hasLocation;
  if (!hasCriteria) return { score: null, matchedSkills: [], missingSkills: [] };

  const title = job.title.toLowerCase();
  const description = job.description.toLowerCase();
  const searchText = `${title} ${description}`;
  const matchedRoleTerms = roleTerms.filter((term) => containsTerm(title, term));
  const matchedSkills = skillTerms.filter((term) => containsTerm(searchText, term));
  const missingSkills = skillTerms.filter((term) => !matchedSkills.includes(term));
  const factors: Array<{ value: number; weight: number }> = [];

  if (roleTerms.length > 0) {
    factors.push({ value: matchedRoleTerms.length / roleTerms.length, weight: 0.45 });
  }
  if (skillTerms.length > 0) {
    factors.push({ value: matchedSkills.length / skillTerms.length, weight: 0.4 });
  }
  if (hasLocation) {
    const desiredLocation = profile.location.trim().toLowerCase();
    const jobLocation = job.location.toLowerCase();
    const locationMatches = jobLocation.includes(desiredLocation) ||
      (desiredLocation === 'remote' && jobLocation.includes('remote'));
    factors.push({ value: locationMatches ? 1 : 0, weight: 0.15 });
  }

  const totalWeight = factors.reduce((total, factor) => total + factor.weight, 0);
  const score = factors.reduce((total, factor) => total + factor.value * factor.weight, 0);

  return {
    score: Math.round((score / totalWeight) * 100),
    matchedSkills,
    missingSkills,
  };
}

export function jobDescriptionText(description: string): string {
  return description
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(?:39|x27);/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
