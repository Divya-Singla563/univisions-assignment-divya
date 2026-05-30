import express, { Request, Response, NextFunction } from 'express';
import router from './routes';
import { errorHandlerMiddleware, ApiError } from './middlewares/errorHandler.middleware';
import logger from './utils/logger';

const app = express();


app.use((req: Request, _res: Response, next: NextFunction) => {
  logger.debug(`[HTTP] Incoming Request: ${req.method} ${req.originalUrl}`);
  next();
});


app.use(express.json());
app.use(express.urlencoded({ extended: true }));


app.use('/', router);


app.use((req: Request, _res: Response, next: NextFunction) => {
  next(new ApiError(404, `Cannot ${req.method} ${req.originalUrl} - Route not found`));
});


app.use(errorHandlerMiddleware);

export default app;
export { app };
