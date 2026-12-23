import { describe, expect, it } from 'vitest';
import { getJobMatch, jobDescriptionText } from '../src/lib/jobs.js';
import { fetchJobListings } from '../server/jobListings.js';

describe('job board matching', () => {
  it('ranks jobs using target role, required skills, and location', () => {
    const profile = {
      role: 'Frontend Engineer',
      location: 'Remote',
      skills: 'React, TypeScript',
    };

    const match = getJobMatch({
      title: 'Frontend Engineer',
      location: 'Remote - US',
      description: 'Build user interfaces with React and TypeScript.',
    }, profile);
    const mismatch = getJobMatch({
      title: 'Account Executive',
      location: 'San Francisco',
      description: 'Develop sales relationships.',
    }, profile);

    expect(match.score).toBe(100);
    expect(match.matchedSkills).toEqual(['react', 'typescript']);
    expect(mismatch.score).toBeLessThan(match.score!);
    expect(mismatch.missingSkills).toEqual(['react', 'typescript']);
  });

  it('does not show a match score when the seeker has no preferences', () => {
    expect(getJobMatch({
      title: 'Software Engineer',
      location: 'Remote',
      description: 'Build software.',
    }, { role: '', location: '', skills: '' }).score).toBeNull();
  });

  it('does not count partial word matches as a matching skill', () => {
    const match = getJobMatch({
      title: 'Platform Engineer',
      location: 'Remote',
      description: 'Build tools with Google Cloud.',
    }, { role: '', location: '', skills: 'Go' });

    expect(match.matchedSkills).toEqual([]);
    expect(match.missingSkills).toEqual(['go']);
  });

  it('converts escaped job descriptions to searchable plain text', () => {
    expect(jobDescriptionText('&lt;p&gt;Build &amp; ship&lt;/p&gt;')).toBe('Build & ship');
  });

  it('loads live roles while rejecting application URLs outside employer sites', async () => {
    const fetcher: typeof fetch = async (input) => {
      const board = String(input).match(/boards\/([^/]+)\/jobs/)?.[1] || '';
      return new Response(JSON.stringify({
        jobs: [
          {
            id: 1,
            title: 'Software Engineer',
            location: { name: 'Remote' },
            absolute_url: `https://boards.greenhouse.io/${board}/jobs/123`,
            content: '&lt;p&gt;TypeScript and React&lt;/p&gt;',
          },
          {
            id: 2,
            title: 'Untrusted listing',
            location: { name: 'Remote' },
            absolute_url: 'https://malicious.example/apply',
          },
        ],
      }), { status: 200 });
    };

    const result = await fetchJobListings(
      { role: 'Software Engineer', location: '', skills: 'TypeScript' },
      {},
      fetcher
    );

    expect(result.jobs).toHaveLength(4);
    expect(result.jobs.every((job) => job.url.startsWith('https://boards.greenhouse.io/'))).toBe(true);
    expect(result.jobs[0].description).toContain('TypeScript');
    expect(result.jobs[0].match.matchedSkills).toContain('typescript');
    expect(result.errors).toEqual([]);
  });

  it('returns partial feed errors instead of failing all available jobs', async () => {
    const fetcher: typeof fetch = async (input) => {
      if (String(input).includes('/stripe/')) return new Response('', { status: 503 });
      return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
    };

    const result = await fetchJobListings(
      { role: '', location: '', skills: '' },
      {},
      fetcher
    );

    expect(result.jobs).toEqual([]);
    expect(result.errors).toEqual(['Stripe job listings could not be loaded.']);
  });

  it('separates internships from regular job listings', async () => {
    const fetcher: typeof fetch = async (input) => {
      const board = String(input).match(/boards\/([^/]+)\/jobs/)?.[1] || '';
      return new Response(JSON.stringify({
        jobs: [
          {
            id: 1,
            title: 'Software Engineering Intern',
            location: { name: 'Remote' },
            absolute_url: `https://boards.greenhouse.io/${board}/jobs/101`,
            content: 'Summer internship for React and TypeScript.',
          },
          {
            id: 2,
            title: 'Software Engineer',
            location: { name: 'Remote' },
            absolute_url: `https://boards.greenhouse.io/${board}/jobs/102`,
            content: 'Full-time role with React and TypeScript.',
          },
        ],
      }), { status: 200 });
    };

    const internships = await fetchJobListings(
      { role: '', location: '', skills: '' },
      { listingType: 'internship' },
      fetcher
    );
    const jobs = await fetchJobListings(
      { role: '', location: '', skills: '' },
      { listingType: 'job' },
      fetcher
    );

    expect(internships.jobs).toHaveLength(4);
    expect(internships.jobs.every((job) => /intern/i.test(job.title))).toBe(true);
    expect(jobs.jobs).toHaveLength(4);
    expect(jobs.jobs.every((job) => !/intern/i.test(job.title))).toBe(true);
  });

  it('paginates large job feeds after applying the profile match', async () => {
    const fetcher: typeof fetch = async (input) => {
      const board = String(input).match(/boards\/([^/]+)\/jobs/)?.[1] || '';
      return new Response(JSON.stringify({
        jobs: Array.from({ length: 45 }, (_, index) => ({
          id: index + 1,
          title: 'Frontend Engineer',
          location: { name: 'Remote' },
          absolute_url: `https://boards.greenhouse.io/${board}/jobs/${index + 1}`,
          content: '&lt;p&gt;React TypeScript&lt;/p&gt;',
          updated_at: '2026-12-01T00:00:00Z',
        })),
      }), { status: 200 });
    };

    const result = await fetchJobListings(
      { role: 'Frontend Engineer', location: 'Remote', skills: 'React TypeScript' },
      { page: 2 },
      fetcher
    );

    expect(result.total).toBe(180);
    expect(result.page).toBe(2);
    expect(result.jobs).toHaveLength(40);
    expect(result.jobs.every((job) => job.match.score === 100)).toBe(true);
  });
});
