import { Request, Response, NextFunction, RequestHandler } from 'express';
import logger from '../utils/logger';

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly errors: any[];

  constructor(statusCode: number, message: string, errors: any[] = []) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export const asyncHandler = (fn: (...args: any[]) => Promise<any>): RequestHandler => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

export const errorHandlerMiddleware = (
  err: any,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  const errors = err.errors || [];

  if (statusCode === 500) {
    logger.error(`[API Error] 500: ${req.method} ${req.originalUrl}`, err);
  } else {
    logger.warn(`[API Warning] ${statusCode}: ${req.method} ${req.originalUrl} - ${message}`);
  }

  res.status(statusCode).json({
    success: false,
    message,
    errors,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });
};
