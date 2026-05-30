import { Router } from 'express';
import { createActivity, CreateActivitySchema } from '../controllers/activity.controller';
import { getUserRisk, GetRiskParamsSchema } from '../controllers/risk.controller';
import { requestOtp, RequestOtpSchema, verifyOtp, VerifyOtpSchema } from '../controllers/otp.controller';
import { checkHealth } from '../controllers/health.controller';
import { validateRequest } from '../middlewares/validation.middleware';
import { asyncHandler } from '../middlewares/errorHandler.middleware';

const router = Router();

router.get('/health', checkHealth);

router.post(
  '/activity',
  validateRequest({ body: CreateActivitySchema }),
  asyncHandler(createActivity)
);


router.get(
  '/risk/:userId',
  validateRequest({ params: GetRiskParamsSchema }),
  asyncHandler(getUserRisk)
);

router.post(
  '/otp/request',
  validateRequest({ body: RequestOtpSchema }),
  asyncHandler(requestOtp)
);

router.post(
  '/otp/verify',
  validateRequest({ body: VerifyOtpSchema }),
  asyncHandler(verifyOtp)
);

export default router;
