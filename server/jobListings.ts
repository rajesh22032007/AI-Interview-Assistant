import { getJobMatch, jobDescriptionText, type JobMatch, type JobProfile } from '../shared/jobs.js';

export interface LiveJob {
  id: number;
  title: string;
  company: string;
  location: string;
  description: string;
  url: string;
  updatedAt: string;
}

export interface JobListingItem extends LiveJob {
  match: JobMatch;
}

export interface JobListingsResult {
  jobs: JobListingItem[];
  errors: string[];
  total: number;
  page: number;
  pageSize: number;
}

export type ListingType = 'job' | 'internship';

interface FeedData {
  jobs: LiveJob[];
  errors: string[];
}

const JOB_SOURCES = [
  { company: 'Stripe', board: 'stripe', allowedHosts: ['stripe.com'] },
  { company: 'Figma', board: 'figma', allowedHosts: ['figma.com'] },
  { company: 'Datadog', board: 'datadoghq.com', allowedHosts: ['datadoghq.com'] },
  { company: 'Cloudflare', board: 'cloudflare', allowedHosts: ['cloudflare.com'] },
] as const;

const PAGE_SIZE = 40;
const CACHE_DURATION_MS = 5 * 60 * 1000;

interface GreenhouseJob {
  id?: number;
  title?: string;
  location?: { name?: string };
  absolute_url?: string;
  content?: string;
  updated_at?: string;
}

interface GreenhouseResponse {
  jobs?: GreenhouseJob[];
}

let cachedFeed: { expiresAt: number; result: Promise<FeedData> } | null = null;

function isAllowedApplicationUrl(rawUrl: string, board: string, hosts: readonly string[]): string | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:') return null;

    const companyHost = hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
    const officialGreenhouseBoard =
      url.hostname === 'boards.greenhouse.io' &&
      url.pathname.startsWith(`/${board}/jobs/`);
    return companyHost || officialGreenhouseBoard ? url.toString() : null;
  } catch {
    return null;
  }
}

async function fetchSourceJobs(
  company: string,
  board: string,
  allowedHosts: readonly string[],
  fetcher: typeof fetch
): Promise<LiveJob[]> {
  const response = await fetcher(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${company} feed returned ${response.status}`);

  const data = await response.json() as GreenhouseResponse;
  if (!Array.isArray(data.jobs)) throw new Error(`${company} feed returned an invalid response`);

  return data.jobs.flatMap((job) => {
    if (
      typeof job.id !== 'number' ||
      typeof job.title !== 'string' ||
      typeof job.absolute_url !== 'string' ||
      typeof job.location?.name !== 'string'
    ) {
      return [];
    }

    const url = isAllowedApplicationUrl(job.absolute_url, board, allowedHosts);
    if (!url) return [];

    return [{
      id: job.id,
      title: job.title,
      company,
      location: job.location.name,
      description: jobDescriptionText(typeof job.content === 'string' ? job.content : '').slice(0, 12000),
      url,
      updatedAt: typeof job.updated_at === 'string' ? job.updated_at : '',
    }];
  });
}

async function loadFeeds(fetcher: typeof fetch): Promise<FeedData> {
  const results = await Promise.allSettled(
    JOB_SOURCES.map((source) =>
      fetchSourceJobs(source.company, source.board, source.allowedHosts, fetcher)
    )
  );
  const jobs: LiveJob[] = [];
  const errors: string[] = [];

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      jobs.push(...result.value);
    } else {
      errors.push(`${JOB_SOURCES[index].company} job listings could not be loaded.`);
    }
  });

  return { jobs, errors };
}

async function getFeed(fetcher: typeof fetch, forceRefresh: boolean): Promise<FeedData> {
  if (fetcher !== fetch) return loadFeeds(fetcher);
  if (!forceRefresh && cachedFeed && cachedFeed.expiresAt > Date.now()) {
    return cachedFeed.result;
  }

  const result = loadFeeds(fetcher);
  cachedFeed = { expiresAt: Date.now() + CACHE_DURATION_MS, result };
  return result;
}

export async function fetchJobListings(
  profile: JobProfile,
  options: { search?: string; page?: number; forceRefresh?: boolean; listingType?: ListingType } = {},
  fetcher: typeof fetch = fetch
): Promise<JobListingsResult> {
  const feed = await getFeed(fetcher, Boolean(options.forceRefresh));
  const search = (options.search || '').trim().toLowerCase();
  const location = profile.location.trim().toLowerCase();
  const listingType = options.listingType || 'job';
  const internshipPattern = /\b(intern|internship|interns|trainee|graduate)\b/i;

  const matchingJobs = feed.jobs
    .filter((job) => {
      const isInternship = internshipPattern.test(`${job.title} ${job.description}`);
      if (listingType === 'internship' ? !isInternship : isInternship) return false;
      if (location && !job.location.toLowerCase().includes(location)) return false;
      if (!search) return true;
      return `${job.title} ${job.company} ${job.location} ${job.description}`
        .toLowerCase()
        .includes(search);
    })
    .map((job) => ({ job, match: getJobMatch(job, profile) }))
    .sort((a, b) => {
      const scoreDifference = (b.match.score ?? -1) - (a.match.score ?? -1);
      if (scoreDifference !== 0) return scoreDifference;
      return b.job.updatedAt.localeCompare(a.job.updatedAt);
    });

  const total = matchingJobs.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(options.page || 1)), pageCount);
  const start = (page - 1) * PAGE_SIZE;
  const jobs = matchingJobs.slice(start, start + PAGE_SIZE).map(({ job, match }) => ({
    ...job,
    description: job.description.slice(0, 1800),
    match,
  }));

  return { jobs, errors: feed.errors, total, page, pageSize: PAGE_SIZE };
}
