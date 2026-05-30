import redisClient from '../config/redis';
import { OTPAudit } from '../models/otpAudit.model';
import { Risk } from '../models/risk.model';
import { ApiError } from '../middlewares/errorHandler.middleware';
import logger from '../utils/logger';

export class OTPService {
  private static LOCKOUT_ATTEMPTS = 3;
  private static OTP_EXPIRY_SECONDS = 300;
  private static LOCKOUT_SECONDS = 900;

  public static async isLockedOut(userId: string): Promise<boolean> {
    if (!redisClient.isOpen) return false;
    const isLocked = await redisClient.exists(`otp_lock:${userId}`);
    return isLocked === 1;
  }

  public static async generateOTP(userId: string): Promise<string> {
    const locked = await this.isLockedOut(userId);
    if (locked) {
      throw new ApiError(429, 'Account is locked out due to too many failed OTP attempts. Please try again after 15 minutes.');
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    if (redisClient.isOpen) {
      await redisClient.set(`otp:${userId}`, otp, { EX: this.OTP_EXPIRY_SECONDS });
      await redisClient.set(`otp_attempts:${userId}`, '0', { EX: this.OTP_EXPIRY_SECONDS });
    }

    await OTPAudit.create({
      userId,
      otp,
      status: 'PENDING',
      attempts: 0,
    });

    logger.info(`[OTP Service] OTP generated for user ${userId}. Code: ${otp} (Expires in 5m)`);
    return otp;
  }

  public static async verifyOTP(userId: string, submittedOtp: string): Promise<boolean> {
    const locked = await this.isLockedOut(userId);
    if (locked) {
      throw new ApiError(429, 'Account is locked out due to too many failed OTP attempts. Please try again after 15 minutes.');
    }

    if (!redisClient.isOpen) {
      throw new ApiError(500, 'Redis connection is unavailable');
    }

    const cachedOtp = await redisClient.get(`otp:${userId}`);
    if (!cachedOtp) {
      await OTPAudit.create({
        userId,
        otp: submittedOtp,
        status: 'EXPIRED',
        attempts: 1,
      });
      throw new ApiError(400, 'OTP has expired or does not exist. Please request a new OTP.');
    }

    if (submittedOtp === cachedOtp) {
      await OTPAudit.create({
        userId,
        otp: submittedOtp,
        status: 'VERIFIED',
        attempts: 0,
        verifiedAt: new Date(),
      });

      await redisClient.del(`otp:${userId}`);
      await redisClient.del(`otp_attempts:${userId}`);

      const riskProfile = await Risk.findOne({ userId });
      if (riskProfile) {
        riskProfile.otpRequired = false;
        await riskProfile.save();

        const redisKey = `risk:${userId}`;
        await redisClient.set(
          redisKey,
          JSON.stringify({
            score: riskProfile.score,
            level: riskProfile.level,
            reasons: riskProfile.reasons,
            otpRequired: false,
            updatedAt: riskProfile.updatedAt,
          }),
          { EX: 3600 }
        );
      }

      logger.info(`[OTP Service] User ${userId} successfully verified OTP.`);
      return true;
    } else {
      const attemptsStr = await redisClient.get(`otp_attempts:${userId}`) || '0';
      const newAttempts = parseInt(attemptsStr, 10) + 1;
      await redisClient.set(`otp_attempts:${userId}`, newAttempts.toString(), { EX: this.OTP_EXPIRY_SECONDS });

      if (newAttempts >= this.LOCKOUT_ATTEMPTS) {
        await redisClient.set(`otp_lock:${userId}`, '1', { EX: this.LOCKOUT_SECONDS });
        await redisClient.del(`otp:${userId}`);
        await redisClient.del(`otp_attempts:${userId}`);

        await OTPAudit.create({
          userId,
          otp: submittedOtp,
          status: 'LOCKED',
          attempts: newAttempts,
        });

        logger.warn(`[OTP Service] User ${userId} locked out for 15 minutes due to too many OTP failures.`);
        throw new ApiError(429, 'Too many failed attempts. Your account has been locked from OTP verification for 15 minutes.');
      } else {
        await OTPAudit.create({
          userId,
          otp: submittedOtp,
          status: 'FAILED',
          attempts: newAttempts,
        });

        const attemptsLeft = this.LOCKOUT_ATTEMPTS - newAttempts;
        logger.warn(`[OTP Service] Invalid OTP submitted by ${userId}. Attempts left: ${attemptsLeft}`);
        throw new ApiError(400, `Invalid OTP. You have ${attemptsLeft} attempts remaining before lockout.`);
      }
    }
  }
}
