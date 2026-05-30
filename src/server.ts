import dotenv from 'dotenv';
dotenv.config();

import app from './app';
import { connectDB, disconnectDB } from './config/db';
import { connectRedis, disconnectRedis } from './config/redis';
import { initializeWorker } from './workers/activity.worker';
import logger from './utils/logger';

const PORT = Number(process.env.PORT) || 3000;

let server: any;
let worker: any;

const boot = async (): Promise<void> => {
  try {
    logger.info('Starting Trust-Signals Risk Engine service...');
    await connectDB();
    await connectRedis();
    worker = initializeWorker();
    server = app.listen(PORT, () => {
      logger.info(`HTTP Server listening successfully on port: ${PORT}`);
      logger.info(`Active environment profile: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (error) {
    logger.error('Critical boot error occurred:', error);
    process.exit(1);
  }
};

const shutdown = async (signal: string): Promise<void> => {
  logger.warn(`Received ${signal}. Starting graceful shutdown...`);
  if (server) {
    server.close(() => {
      logger.info('HTTP Server stopped accepting new requests.');
    });
  }
  if (worker) {
    logger.info('Closing background worker connection...');
    await worker.close();
    logger.info('Background worker closed.');
  }

  logger.info('Closing Redis cache connection...');
  await disconnectRedis();

  logger.info('Closing MongoDB connection...');
  await disconnectDB();

  logger.info('Graceful shutdown completed successfully. Exiting.');
  process.exit(0);
};


process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));


boot();
