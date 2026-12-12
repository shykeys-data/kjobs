import { ArgumentsHost, Catch, HttpException, type ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import { PROBLEM_TYPES, problemUri, type Problem, type ProblemType } from '@kjobs/shared';

/** An error the API reports as RFC 9457 problem details. */
export class ProblemException extends Error {
  constructor(
    readonly type: ProblemType,
    readonly detail?: string,
    readonly errors?: Problem['errors'],
    readonly headers: Record<string, string> = {},
  ) {
    super(detail ?? PROBLEM_TYPES[type].title);
  }
}

const STATUS_TO_TYPE: Record<number, ProblemType> = {
  400: 'validation-error',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not-found',
  409: 'duplicate',
  410: 'job-closed',
  413: 'validation-error',
  422: 'validation-error',
  429: 'rate-limited',
};

/** Turns every error into application/problem+json. Never leaks stack traces. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  constructor(private readonly log: (msg: string, meta?: Record<string, unknown>) => void = () => {}) {}

  catch(err: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    let type: ProblemType = 'server-error';
    let detail: string | undefined;
    let errors: Problem['errors'];
    let headers: Record<string, string> = {};

    if (err instanceof ProblemException) {
      ({ type, detail, errors, headers } = err);
    } else if (err instanceof HttpException) {
      type = STATUS_TO_TYPE[err.getStatus()] ?? (err.getStatus() >= 500 ? 'server-error' : 'validation-error');
      if (type !== 'not-found') detail = err.message;
    } else if (err instanceof SyntaxError && 'body' in (err as object)) {
      type = 'validation-error';
      detail = 'The request body is not valid JSON.';
    } else {
      this.log('request.error', { path: req.path, err: err instanceof Error ? err.message : String(err) });
    }

    const { status, title } = PROBLEM_TYPES[type];
    const body: Problem = { type: problemUri(type), title, status, instance: req.originalUrl.split('?')[0] };
    if (detail) body.detail = detail;
    if (errors?.length) body.errors = errors;
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    res.status(status).type('application/problem+json').send(JSON.stringify(body));
  }
}
