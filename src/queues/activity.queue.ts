import { Queue } from 'bullmq';
import { redisConnectionOptions } from '../config/redis';
import logger from '../utils/logger';

export interface ActivityJobPayload {
  userId: string;
  activityId: string;
}

export const activityQueue = new Queue<ActivityJobPayload>('activity-queue', {
  connection: redisConnectionOptions,
  defaultJobOptions: {
    attempts: 3, 
    backoff: {
      type: 'exponential',
      delay: 5000, 
    },
    removeOnComplete: true, 
    removeOnFail: false,   
  },
});

logger.info('BullMQ activity-queue instance initialized.');
