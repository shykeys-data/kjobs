import { Form, Link, useNavigation } from 'react-router';
import type { Route } from './+types/employer-verify';
import { verifyEmployerJob } from '@kjobs/core';

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export function loader({ request }: Route.LoaderArgs) {
  const token = new URL(request.url).searchParams.get('token') ?? '';
  return { token: TOKEN.test(token) ? token : null };
}

/** A button press confirms, because mail scanners open links and would use up the token. */
export async function action({ request, context }: Route.ActionArgs) {
  const token = String((await request.formData()).get('token') ?? '');
  const r = TOKEN.test(token) ? await verifyEmployerJob(context.db, token) : null;
  return { result: r?.status ?? 'invalid' };
}

export const meta: Route.MetaFunction = () => [{ title: 'Confirm your job | Korrect Jobs' }, { name: 'robots', content: 'noindex' }];

export default function Verify({ loaderData, actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== 'idle';
  const r = actionData?.result;
  return (
    <main id="main" className="wrap page">
      {r === 'live' && (
        <>
          <h1>Your job is live</h1>
          <p>Thanks for confirming. Job seekers can see it now.</p>
        </>
      )}
      {r === 'in_review' && (
        <>
          <h1>Thanks, your job is with our moderators</h1>
          <p>We review a new employer's first job, usually the same day, and email you when it goes live.</p>
        </>
      )}
      {(r === 'invalid' || (!r && !loaderData.token)) && (
        <>
          <h1>This link has expired</h1>
          <p>It may have been used already. If your job isn't live yet, post it again and we'll send a fresh link.</p>
          <Link className="btn btn-primary" to="/post-a-job">
            Post a job
          </Link>
        </>
      )}
      {!r && loaderData.token && (
        <>
          <h1>Confirm your job</h1>
          <p>Press the button to confirm your email address and send your job to go live.</p>
          <Form method="post">
            <input type="hidden" name="token" value={loaderData.token} />
            <button type="submit" className="btn btn-primary press cta" disabled={busy}>
              {busy ? 'Confirming…' : 'Confirm my job'}
            </button>
          </Form>
        </>
      )}
    </main>
  );
}
