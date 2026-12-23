import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  ExternalLink,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiRequest } from '../lib/api';
import type { JobForMatching, JobMatch, JobProfile } from '../lib/jobs';

const PROFILE_KEY = 'elevateiq_job_profile_v1';
const SETUP_DRAFT_KEY = 'elevateiq_setup_draft_v1';

interface LiveJob extends JobForMatching {
  id: number;
  company: string;
  url: string;
  updatedAt: string;
}

interface JobListingsResponse {
  jobs: Array<LiveJob & { match: JobMatch }>;
  errors: string[];
  total: number;
  page: number;
  pageSize: number;
}

function loadJobProfile(defaultRole: string, profileKey = PROFILE_KEY): JobProfile {
  try {
    const saved = localStorage.getItem(profileKey);
    if (saved) {
      const profile = JSON.parse(saved) as Partial<JobProfile>;
      return {
        role: typeof profile.role === 'string' ? profile.role : defaultRole,
        location: typeof profile.location === 'string' ? profile.location : '',
        skills: typeof profile.skills === 'string' ? profile.skills : '',
      };
    }

    const setup = localStorage.getItem(SETUP_DRAFT_KEY);
    const draft = setup ? JSON.parse(setup) as { roleTitle?: unknown } : {};
    return {
      role: typeof draft.roleTitle === 'string' ? draft.roleTitle : defaultRole,
      location: '',
      skills: '',
    };
  } catch {
    return { role: defaultRole, location: '', skills: '' };
  }
}

function formatUpdatedDate(updatedAt: string): string | null {
  const date = new Date(updatedAt);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function InternshipsPage() {
  return <CareerListingsPage listingType="internship" />;
}

export function JobsPage() {
  return <CareerListingsPage listingType="job" />;
}

function CareerListingsPage({ listingType }: { listingType: 'job' | 'internship' }) {
  const { user } = useAuth();
  const profileKey = listingType === 'internship'
    ? 'elevateiq_internship_profile_v1'
    : 'elevateiq_job_profile_v1';
  const listingLabel = listingType === 'internship' ? 'Internship' : 'Job';
  const listingLabelLower = listingType === 'internship' ? 'internship' : 'job';
  const [profile, setProfile] = useState<JobProfile>(() => loadJobProfile(user?.headline || '', profileKey));
  const [query, setQuery] = useState('');
  const [jobs, setJobs] = useState<Array<LiveJob & { match: JobMatch }>>([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(40);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem(profileKey, JSON.stringify(profile));
    } catch {
      // Preferences remain usable for this visit if browser storage is unavailable.
    }
  }, [profile, profileKey]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setErrors([]);
    const params = new URLSearchParams({
      role: profile.role,
      location: profile.location,
      skills: profile.skills,
      search: query,
      page: String(page),
      listingType,
    });
    if (refreshKey > 0) params.set('refresh', '1');

    const timer = window.setTimeout(() => {
      apiRequest<JobListingsResponse>(`/api/jobs?${params.toString()}`, { signal: controller.signal })
        .then((response) => {
          if (controller.signal.aborted) return;
          setJobs(response.jobs);
          setTotal(response.total);
          setPage(response.page);
          setPageSize(response.pageSize);
          setErrors(response.errors);
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setJobs([]);
          setTotal(0);
          setErrors([error instanceof ApiError ? error.message : `${listingLabel} listings could not be loaded.`]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [profile, query, page, refreshKey, listingType]);

  const updateProfile = (key: keyof JobProfile, value: string) => {
    setProfile((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Career Opportunities</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">Live {listingLabel} Board</h1>
        <p className="mt-1 text-sm text-slate-500">
          Browse current {listingLabelLower} openings from company career feeds. Compare postings with your goals, then apply on the employer&rsquo;s official site.
        </p>
      </header>

      <section className="surface-card p-4 sm:p-5" aria-labelledby="job-preferences-heading">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-indigo-50 p-2 text-indigo-700">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 id="job-preferences-heading" className="text-sm font-bold text-slate-900">Your {listingLabelLower} requirements</h2>
            <p className="mt-0.5 text-xs text-slate-500">Used by this app to rank listings; these details are never sent to employers.</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <label className="text-xs font-semibold text-slate-700">
            Target role
            <input
              value={profile.role}
              onChange={(event) => updateProfile('role', event.target.value)}
              maxLength={100}
              placeholder="e.g. Frontend Engineer"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-400"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Location
            <input
              value={profile.location}
              onChange={(event) => updateProfile('location', event.target.value)}
              maxLength={100}
              placeholder="e.g. India or Remote"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-400"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Skills or requirements
            <input
              value={profile.skills}
              onChange={(event) => updateProfile('skills', event.target.value)}
              maxLength={500}
              placeholder="e.g. React, TypeScript, Python"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-400"
            />
          </label>
        </div>
      </section>

      <section className="surface-card flex flex-col gap-3 p-4 sm:flex-row">
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            maxLength={120}
            placeholder={`Search title, company, or ${listingLabelLower} description`}
            aria-label={`Search current ${listingLabelLower} listings`}
            className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-400"
          />
        </label>
        <button
          type="button"
          onClick={() => setRefreshKey((key) => key + 1)}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh {listingLabelLower}s
        </button>
      </section>

      {errors.length > 0 && (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errors.join(' ')}{jobs.length > 0 ? ' Showing openings from the feeds that responded.' : ' Please retry in a moment.'}</span>
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-slate-500">
          {loading ? 'Loading live openings…' : `${total} ${total === 1 ? 'opening' : 'openings'} found`}
        </p>
        {profile.role || profile.skills ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Ranked by your requirements
          </span>
        ) : null}
      </div>

      {loading && jobs.length === 0 ? (
        <div className="grid gap-4 xl:grid-cols-2" aria-label={`Loading ${listingLabelLower}s`}>
          {[0, 1, 2, 3].map((item) => <div key={item} className="skeleton-shimmer h-56 rounded-2xl" />)}
        </div>
      ) : jobs.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {jobs.map((job) => {
            const { match } = job;
            const updatedDate = formatUpdatedDate(job.updatedAt);
            return (
              <article key={`${job.company}-${job.id}`} className="surface-card surface-card-hover flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-slate-900">{job.title}</h2>
                    <p className="mt-1 text-sm font-medium text-indigo-700">{job.company}</p>
                  </div>
                  {match.score !== null && (
                    <div className="shrink-0 rounded-xl bg-indigo-50 px-3 py-2 text-center">
                      <p className="text-lg font-bold leading-none text-indigo-700">{match.score}%</p>
                      <p className="mt-1 text-[10px] font-semibold text-indigo-600">match</p>
                    </div>
                  )}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{job.location}</span>
                  {updatedDate && <span>Updated {updatedDate}</span>}
                </div>
                {match.score !== null && (
                  <div className="mt-4">
                    {match.matchedSkills.length > 0 ? (
                      <p className="text-xs text-slate-600">
                        <span className="font-semibold text-emerald-700">Skills found:</span> {match.matchedSkills.slice(0, 6).join(', ')}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500">Check the posting for the qualifications that matter most to you.</p>
                    )}
                    {match.missingSkills.length > 0 && (
                      <p className="mt-1 text-xs text-slate-500">Not mentioned: {match.missingSkills.slice(0, 5).join(', ')}</p>
                    )}
                  </div>
                )}
                <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-slate-600">
                  {job.description || 'Open the employer listing to review the full role description and requirements.'}
                </p>
                <a
                  href={job.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  Apply on {job.company}
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </article>
            );
          })}
        </div>
      ) : !loading && jobs.length === 0 && errors.length > 0 ? (
        <div className="surface-card p-8 text-center">
          <AlertCircle className="mx-auto h-9 w-9 text-amber-500" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-slate-800">{listingLabel} listings are temporarily unavailable</h2>
          <p className="mt-1 text-xs text-slate-500">The employer feeds could not be reached. Please try again.</p>
          <button
            type="button"
            onClick={() => setRefreshKey((key) => key + 1)}
            className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Retry
          </button>
        </div>
      ) : !loading && jobs.length === 0 && errors.length === 0 ? (
        <div className="surface-card p-8 text-center">
          <Briefcase className="mx-auto h-9 w-9 text-slate-300" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-slate-800">No open {listingLabelLower}s found right now</h2>
          <p className="mt-1 text-xs text-slate-500">Try refreshing later; employer listings change frequently.</p>
        </div>
      ) : !loading ? (
        <div className="surface-card p-8 text-center">
          <Search className="mx-auto h-9 w-9 text-slate-300" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-slate-800">No matching {listingLabelLower}s</h2>
          <p className="mt-1 text-xs text-slate-500">Adjust your search or location filter to see more listings.</p>
        </div>
      ) : null}

      {total > pageSize && (
        <nav aria-label="Job result pages" className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page <= 1 || loading}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-xs text-slate-500">Page {page} of {Math.ceil(total / pageSize)}</span>
          <button
            type="button"
            onClick={() => setPage((current) => current + 1)}
            disabled={page >= Math.ceil(total / pageSize) || loading}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"
          >
            Next
          </button>
        </nav>
      )}

      <p className="text-xs leading-relaxed text-slate-500">
        Match scores are estimates based on text in your requirements and job listings—not eligibility decisions. Review the complete requirements and submit your application on the employer&rsquo;s site. Openings come from participating company career feeds.
      </p>
    </div>
  );
}
