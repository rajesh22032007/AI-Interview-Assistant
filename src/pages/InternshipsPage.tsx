import { Briefcase, Clock, ExternalLink, MapPin, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

const opportunities = [
  { id: 1, title: 'Software Engineering Internships', company: 'Google', location: 'Global', duration: '10-12 weeks', mode: 'Hybrid', type: 'Engineering', featured: true, applyUrl: 'https://careers.google.com/students/' },
  { id: 2, title: 'Students & Internships', company: 'Microsoft', location: 'Global', duration: '12-16 weeks', mode: 'Hybrid', type: 'Engineering', featured: true, applyUrl: 'https://jobs.careers.microsoft.com/global/en/search?lc=India&exp=Students%20and%20graduates' },
  { id: 3, title: 'University Internship Programs', company: 'Amazon', location: 'Global', duration: '12 weeks', mode: 'Remote', type: 'Technology', featured: false, applyUrl: 'https://www.amazon.jobs/en/teams/internships-for-students' },
  { id: 4, title: 'Internships & Early Careers', company: 'Adobe', location: 'Global', duration: '12-16 weeks', mode: 'Hybrid', type: 'Design', featured: false, applyUrl: 'https://www.adobe.com/careers.html' },
];

export function InternshipsPage() {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('All');

  const filtered = useMemo(() => opportunities.filter((item) => {
    const matchesQuery = `${item.title} ${item.company} ${item.type}`.toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (mode === 'All' || item.mode === mode);
  }), [query, mode]);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Career Opportunities</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">Internship Board</h1>
        <p className="mt-1 text-sm text-slate-500">Browse verified company career portals and apply directly on the employer website.</p>
      </div>

      <div className="surface-card flex flex-col gap-3 p-4 sm:flex-row">
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search role, company, or field" className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-400" />
        </label>
        <select value={mode} onChange={(event) => setMode(event.target.value)} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-400">
          <option>All</option>
          <option>Remote</option>
          <option>Hybrid</option>
          <option>On-site</option>
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {filtered.map((item) => (
          <article key={item.id} className="surface-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                {item.featured && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">Featured</span>}
                <h2 className="mt-2 text-base font-bold text-slate-900">{item.title}</h2>
                <p className="mt-1 text-sm font-medium text-indigo-700">{item.company}</p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                <Briefcase className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {item.location}</span>
              <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {item.duration}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold">{item.mode}</span>
            </div>
            <a href={item.applyUrl} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100">
              Apply on {item.company}
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          </article>
        ))}
      </div>
    </div>
  );
}
