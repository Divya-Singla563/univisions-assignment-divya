import { createClient } from 'redis';
import logger from '../utils/logger';

const host = process.env.REDIS_HOST || '127.0.0.1';
const port = Number(process.env.REDIS_PORT) || 6379;

export const redisConnectionOptions = {
  host,
  port,
  maxRetriesPerRequest: null, 
};


export const redisClient = createClient({
  url: `redis://${host}:${port}`,
  socket: {
    connectTimeout: 1000,
    reconnectStrategy: (retries) => {
      if (retries > 1) {
        return new Error('Redis connection retry limit reached.');
      }
      return 100;
    },
  },
});

redisClient.on('connect', () => {
  logger.info(`Redis client connecting to ${host}:${port}...`);
});

redisClient.on('ready', () => {
  logger.info('Redis client connected and ready.');
});

redisClient.on('error', (err) => {
  logger.error('Redis Client Connection Error:', err);
});

export const connectRedis = async (): Promise<void> => {
  if (!redisClient.isOpen) {
    try {
      await redisClient.connect();
    } catch (err) {
      logger.error('Failed to connect to Redis on startup. Connection will automatically retry in the background...', err);
    }
  }
};

export const disconnectRedis = async (): Promise<void> => {
  if (redisClient.isOpen) {
    await redisClient.disconnect();
  }
};
export default redisClient;
