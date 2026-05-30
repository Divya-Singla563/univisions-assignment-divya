import { Worker, Job } from 'bullmq';
import { redisConnectionOptions, redisClient } from '../config/redis';
import { Activity } from '../models/activity.model';
import { Risk } from '../models/risk.model';
import { OTPAudit } from '../models/otpAudit.model';
import { RiskEngine } from '../risk/riskEngine';
import logger from '../utils/logger';

export const initializeWorker = (): Worker => {
  const worker = new Worker(
    'activity-queue',
    async (job: Job) => {
      const { userId, activityId } = job.data;
      logger.info(`[Worker] Processing activity event: job=${job.id}, user=${userId}, activity=${activityId}`);

      const currentActivity = await Activity.findById(activityId);
      if (!currentActivity) {
        logger.warn(`[Worker] Activity not found: ${activityId}. Skipping.`);
        return;
      }

      const history = await Activity.find({
        userId,
        _id: { $ne: activityId },
      })
        .sort({ createdAt: -1 })
        .limit(20);

      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const otpAudits = await OTPAudit.find({
        userId,
        createdAt: { $gte: oneHourAgo },
      }).sort({ createdAt: -1 });

      const currentRiskProfile = await Risk.findOne({ userId });

      const riskResult = RiskEngine.calculateRisk(
        currentActivity,
        history,
        otpAudits,
        currentRiskProfile
      );

      const updatedRisk = await Risk.findOneAndUpdate(
        { userId },
        {
          score: riskResult.score,
          level: riskResult.level,
          reasons: riskResult.reasons,
          otpRequired: riskResult.otpRequired,
        },
        { upsert: true, new: true }
      );

      const redisKey = `risk:${userId}`;
      if (redisClient.isOpen) {
        await redisClient.set(
          redisKey,
          JSON.stringify({
            score: updatedRisk.score,
            level: updatedRisk.level,
            reasons: updatedRisk.reasons,
            otpRequired: updatedRisk.otpRequired,
            updatedAt: updatedRisk.updatedAt,
          }),
          { EX: 3600 }
        );
        logger.debug(`[Worker] Risk cached in Redis for ${userId}`);
      }

      if (updatedRisk.otpRequired) {
        logger.warn(
          `[SECURITY ALERT] SUSPICIOUS ACTIVITY DETECTED FOR USER ${userId}. ` +
          `Risk Score: ${updatedRisk.score} (${updatedRisk.level}). Reasons: ${updatedRisk.reasons.join(', ')}. ` +
          `MFA OTP Verification has been flag-triggered!`
        );
      }
    },
    {
      connection: redisConnectionOptions,
      concurrency: 1,
    }
  );

  worker.on('active', (job) => {
    logger.info(`[Worker] Job ${job.id} has started processing.`);
  });

  worker.on('completed', (job) => {
    logger.info(`[Worker] Job ${job.id} successfully completed.`);
  });

  worker.on('failed', (job, err) => {
    logger.error(`[Worker] Job ${job?.id} failed with error:`, err);
  });

  worker.on('error', (err) => {
    logger.error(`[Worker] Worker internal error:`, err);
  });

  logger.info('BullMQ worker process initialized and listening for events.');
  return worker;
};
