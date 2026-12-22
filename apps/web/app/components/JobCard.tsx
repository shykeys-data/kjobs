import { Link, useUi } from '../lib/i18n';
import type { CardVM } from '../lib/types';
import { Badge, VerifiedTag } from './Badge';
import { Mark } from './Mark';
import { SaveIcon } from './SaveButton';
import { NewTag } from './NewTag';

/** Grid card on the home page (mockup Main: "Remote jobs open to…"). */
export function JobCard({ job, delay = 0 }: { job: CardVM; delay?: number }) {
  const ui = useUi();
  return (
    <Link to={job.path} className="job-card lift rise" style={{ animationDelay: `${delay}ms` }} prefetch="intent">
      <div className="head">
        <Mark job={job} />
        <div style={{ minWidth: 0 }}>
          <div className="title clamp2" title={job.title}>
            {job.title}
          </div>
          <div className="co" dir="auto">
            {job.company}
          </div>
        </div>
      </div>
      <div className="tags">
        <Badge badge={job.badge} />
        <span className="chip-flat">{job.type}</span>
        <NewTag addedIso={job.addedIso} />
      </div>
      <div className="pay num">{job.salary}</div>
      <div className="foot">
        <span>{ui.via(job.source)}</span>
        <time dateTime={job.postedIso}>{job.posted}</time>
      </div>
    </Link>
  );
}

/** List row on search, hub and company pages (mockup Search / CountryHub). */
export function JobRow({ job, heading = 'h2' }: { job: CardVM; heading?: 'h2' | 'h3' }) {
  const H = heading;
  const ui = useUi();
  return (
    <article className="job-row lift">
      <Mark job={job} size={48} />
      <div className="body">
        <div>
          <H className="clamp2" title={job.title}>
            <Link to={job.path} prefetch="intent">
              {job.title}
            </Link>
          </H>
          <div className="co">
            <span dir="auto">{job.company}</span>
            {job.verified && <VerifiedTag />}
          </div>
        </div>
        <div className="tags">
          <Badge badge={job.badge} />
          <NewTag addedIso={job.addedIso} />
          <span className="chip-flat">{job.type}</span>
          {!job.remote && <span className="chip-flat">{job.place}</span>}
          <span className="pay num">{job.salary}</span>
        </div>
        <div className="meta">
          {ui.via(job.source)} · <time dateTime={job.postedIso}>{job.posted}</time>
        </div>
      </div>
      <SaveIcon job={{ id: job.id, path: job.path, title: job.title, company: job.company }} />
    </article>
  );
}
