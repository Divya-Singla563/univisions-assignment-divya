import { Request, Response } from 'express';
import { z } from 'zod';
import { OTPService } from '../services/otp.service';

export const RequestOtpSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
});

export const VerifyOtpSchema = z.object({
  userId: z.string().min(1, 'userId is required'),
  otp: z
    .string()
    .length(6, 'OTP must be exactly 6 characters')
    .regex(/^\d+$/, 'OTP must contain digits only'),
});

export const requestOtp = async (req: Request, res: Response): Promise<void> => {
  const { userId } = req.body;

  const otp = await OTPService.generateOTP(userId);

  res.status(200).json({
    success: true,
    message: 'OTP generated successfully.',
    data: {
      otp,
    },
  });
};

export const verifyOtp = async (req: Request, res: Response): Promise<void> => {
  const { userId, otp } = req.body;

  await OTPService.verifyOTP(userId, otp);

  res.status(200).json({
    success: true,
    message: 'OTP verified successfully. Suspicious lockout flags have been cleared.',
  });
};
