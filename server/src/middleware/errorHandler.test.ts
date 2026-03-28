import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { ZodError, z } from 'zod';
import { errorHandler } from './errorHandler.js';

function createMockRes() {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
  return res;
}

const req = {} as Request;
const next = vi.fn() as NextFunction;

describe('errorHandler', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('should return 400 with VALIDATION_ERROR for ZodError', () => {
    const schema = z.object({ name: z.string(), age: z.number() });
    let zodErr: ZodError;
    try {
      schema.parse({ name: 123, age: 'bad' });
      throw new Error('should not reach');
    } catch (e) {
      zodErr = e as ZodError;
    }

    const res = createMockRes();
    errorHandler(zodErr!, req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.message).toBe('Invalid request parameters');
    expect(Array.isArray(body.error.details)).toBe(true);
    expect(body.error.details.length).toBeGreaterThan(0);
    expect(body.error.details[0]).toHaveProperty('path');
    expect(body.error.details[0]).toHaveProperty('message');
  });

  it('should return 409 with CONFLICT for "already taken" errors', () => {
    const res = createMockRes();
    errorHandler(new Error('Username already taken'), req, res, next);

    expect(res.status).toHaveBeenCalledWith(409);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body.error.code).toBe('CONFLICT');
    expect(body.error.message).toBe('Username already taken');
  });

  it('should return 409 with CONFLICT for "Username already" errors', () => {
    const res = createMockRes();
    errorHandler(new Error('Username already exists'), req, res, next);

    expect(res.status).toHaveBeenCalledWith(409);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body.error.code).toBe('CONFLICT');
  });

  it('should return 403 with FORBIDDEN for "Erosion too high" errors', () => {
    const res = createMockRes();
    errorHandler(new Error('Erosion too high to proceed'), req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body.error.code).toBe('FORBIDDEN');
    expect(body.error.message).toBe('Erosion too high to proceed');
  });

  it('should return 400 with BAD_REQUEST for "Insufficient" errors', () => {
    const res = createMockRes();
    errorHandler(new Error('Insufficient ling coins'), req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body.error.code).toBe('BAD_REQUEST');
    expect(body.error.message).toBe('Insufficient ling coins');
  });

  it('should return 400 with BAD_REQUEST for "not found" errors', () => {
    const res = createMockRes();
    errorHandler(new Error('Character not found'), req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body.error.code).toBe('BAD_REQUEST');
    expect(body.error.message).toBe('Character not found');
  });

  it('should return 400 with BAD_REQUEST for "does not belong" errors', () => {
    const res = createMockRes();
    errorHandler(new Error('Character does not belong to player'), req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body.error.code).toBe('BAD_REQUEST');
  });

  it('should return 500 with INTERNAL_ERROR for unknown errors and log them', () => {
    const res = createMockRes();
    const unknownErr = new Error('database connection lost');
    errorHandler(unknownErr, req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(body.error.message).toBe('An internal error occurred');
    // Should not expose internal details
    expect(body.error.details).toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });

  it('should return 500 for non-Error objects', () => {
    const res = createMockRes();
    errorHandler('some string error', req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(body.error.message).toBe('An internal error occurred');
  });

  it('should return 500 for null/undefined errors', () => {
    const res = createMockRes();
    errorHandler(null, req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    const body = (res.json as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body.error.code).toBe('INTERNAL_ERROR');
  });
});
