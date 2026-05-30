import redisClient from '../config/redis';
import { Risk, RiskLevel } from '../models/risk.model';
import logger from '../utils/logger';

export interface RiskProfileResponse {
  score: number;
  level: RiskLevel;
  reasons: string[];
  otpRequired: boolean;
}

export class RiskService {
  public static async getUserRisk(userId: string): Promise<RiskProfileResponse> {
    const redisKey = `risk:${userId}`;

    if (redisClient.isOpen) {
      try {
        const cachedRisk = await redisClient.get(redisKey);
        if (cachedRisk) {
          logger.debug(`[Risk Service] Cache hit for user risk profile: ${userId}`);
          return JSON.parse(cachedRisk) as RiskProfileResponse;
        }
      } catch (cacheErr) {
        logger.error(`[Risk Service] Redis cache retrieval error for ${userId}:`, cacheErr);
      }
    }

    logger.info(`[Risk Service] Cache miss. Fetching risk profile from MongoDB for: ${userId}`);
    const riskProfile = await Risk.findOne({ userId });

    if (riskProfile) {
      const response: RiskProfileResponse = {
        score: riskProfile.score,
        level: riskProfile.level,
        reasons: riskProfile.reasons,
        otpRequired: riskProfile.otpRequired,
      };

      if (redisClient.isOpen) {
        try {
          await redisClient.set(redisKey, JSON.stringify(response), { EX: 3600 });
          logger.debug(`[Risk Service] Populated Redis cache for user: ${userId}`);
        } catch (cacheErr) {
          logger.error(`[Risk Service] Redis cache set error for ${userId}:`, cacheErr);
        }
      }

      return response;
    }

    logger.debug(`[Risk Service] No risk record found for user ${userId}. Returning default low risk profile.`);
    return {
      score: 0,
      level: 'LOW',
      reasons: [],
      otpRequired: false,
    };
  }
}
