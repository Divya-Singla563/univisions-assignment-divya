import { Request, Response } from 'express';
import { z } from 'zod';
import { RiskService } from '../services/risk.service';

export const GetRiskParamsSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
});

export const getUserRisk = async (req: Request, res: Response): Promise<void> => {
  const { userId } = GetRiskParamsSchema.parse(req.params);

  const riskData = await RiskService.getUserRisk(userId);

  res.status(200).json({
    success: true,
    data: {
      score: riskData.score,
      level: riskData.level,
      reasons: riskData.reasons,
      otpRequired: riskData.otpRequired,
    },
  });
};
