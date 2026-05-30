import { Request, Response } from 'express';
import { z } from 'zod';
import { Activity } from '../models/activity.model';
import { activityQueue } from '../queues/activity.queue';
import logger from '../utils/logger';

export const CreateActivitySchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  type: z.string().min(1, 'type is required'),
  ip: z.string().min(1, 'ip is required'),
  device: z.string().min(1, 'device is required'),
  location: z.string().min(1, 'location is required'),
  metadata: z.record(z.string(), z.any()).optional().default({}),
});

export const createActivity = async (req: Request, res: Response): Promise<void> => {
  const payload = req.body;

  const activity = await Activity.create(payload);
  logger.info(`[Activity Controller] Logged activity in MongoDB: ${activity._id} for user ${activity.userId}`);

  const job = await activityQueue.add(`risk-eval-${activity.userId}`, {
    userId: activity.userId,
    activityId: String(activity._id),
  });

  logger.info(`[Activity Controller] Pushed job ${job.id} to activity-queue for evaluation`);

  res.status(202).json({
    success: true,
    message: 'Activity received and queued for risk processing',
    data: {
      activityId: activity._id,
      jobId: job.id,
    },
  });
};
