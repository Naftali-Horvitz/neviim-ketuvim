import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../lib/api/client.ts';
import { ErrorState } from './States.tsx';

const render = (error: Error) =>
  renderToString(<ErrorState error={error} onRetry={() => undefined} />);

describe('ErrorState', () => {
  it('blames the connection only when the API could not be reached', () => {
    expect(render(new ApiError('x', 'NETWORK_ERROR'))).toContain('החיבור לאינטרנט');
    const serverError = render(new ApiError('x', 'INTERNAL_ERROR', 500));
    expect(serverError).toContain('משהו השתבש אצלנו');
    expect(serverError).not.toContain('החיבור לאינטרנט');
  });
});
