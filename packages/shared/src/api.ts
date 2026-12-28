/** REST API envelope types. Every success is `{ data }`, every failure is `{ error }`. */

export type ApiSuccess<T> = { data: T };

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'SERVICE_UNAVAILABLE'
  | 'TEXT_UNAVAILABLE'
  | 'TEXT_TOO_LONG'
  | 'TEXT_SOURCE_FAILED'
  | 'INTERNAL_ERROR';

export type ApiErrorBody = {
  error: {
    code: ApiErrorCode;
    message: string;
  };
};

export type HealthStatus = {
  status: 'ok' | 'degraded';
  database: 'ok' | 'unavailable';
  uptimeSeconds: number;
  timestamp: string;
};
