import { logger } from './logger';

// ─── Base ─────────────────────────────────────────────────────────────────────

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, message: string, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ─── HTTP 4xx ─────────────────────────────────────────────────────────────────

export class ValidationError extends AppError {
  readonly details?: unknown;
  constructor(message: string, details?: unknown) {
    super(422, message, 'VALIDATION_ERROR');
    this.details = details;
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string) {
    super(404, `${resource} not found`, 'NOT_FOUND');
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(401, message, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(403, message, 'FORBIDDEN');
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, message, 'CONFLICT');
  }
}

export class RateLimitError extends AppError {
  constructor() {
    super(429, 'Too many requests', 'RATE_LIMITED');
  }
}

// ─── HTTP 5xx ─────────────────────────────────────────────────────────────────

export class ExternalServiceError extends AppError {
  constructor(service: string, message: string) {
    super(502, `${service}: ${message}`, 'EXTERNAL_SERVICE_ERROR');
    logger.error('External service error', { service, message });
  }
}

// ─── Type guard ───────────────────────────────────────────────────────────────

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}
