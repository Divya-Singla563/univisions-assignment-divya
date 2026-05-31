import { Request, Response } from 'express';
import mongoose from 'mongoose';
import redisClient from '../config/redis';
import { activityQueue } from '../queues/activity.queue';
import logger from '../utils/logger';

export const checkHealth = async (_req: Request, res: Response): Promise<void> => {
  let mongoStatus = 'DISCONNECTED';
  let redisStatus = 'DISCONNECTED';
  let queueStatus = 'INACTIVE';
  let healthy = true;

  if (mongoose.connection.readyState === 1) {
    mongoStatus = 'CONNECTED';
  } else {
    healthy = false;
  }

  if (redisClient.isOpen) {
    try {
      const ping = await redisClient.ping();
      if (ping === 'PONG') {
        redisStatus = 'CONNECTED';
      } else {
        healthy = false;
        redisStatus = 'UNHEALTHY_PING';
      }
    } catch (err) {
      healthy = false;
      redisStatus = `ERROR: ${(err as Error).message}`;
    }
  } else {
    healthy = false;
  }

  try {
    const client = await activityQueue.client;
    const ping = await (client as any).ping();
    if (ping === 'PONG') {
      queueStatus = 'ACTIVE';
    } else {
      healthy = false;
      queueStatus = 'UNHEALTHY_QUEUE_CLIENT';
    }
  } catch (err) {
    healthy = false;
    queueStatus = `ERROR: ${(err as Error).message}`;
  }
  

  const responseBody = {
    success: healthy,
    timestamp: new Date().toISOString(),
    data: {
      mongodb: mongoStatus,
      redis: redisStatus,
      queue: queueStatus,
    },
  };

  if (healthy) {
    res.status(200).json(responseBody);
  } else {
    logger.error('[Health Check Failure] Some backing components are unhealthy:', responseBody);
    res.status(503).json(responseBody);
  }
};
