import { Schema, model, Document } from 'mongoose';

export type OTPAuditStatus = 'PENDING' | 'VERIFIED' | 'FAILED' | 'EXPIRED' | 'LOCKED';

export interface IOTPAudit extends Document {
  userId: string;
  otp: string;
  status: OTPAuditStatus;
  attempts: number;
  verifiedAt?: Date;
  createdAt: Date;
}

const OTPAuditSchema = new Schema<IOTPAudit>(
  {
    userId: { type: String, required: true, index: true },
    otp: { type: String, required: true },
    status: {
      type: String,
      required: true,
      enum: ['PENDING', 'VERIFIED', 'FAILED', 'EXPIRED', 'LOCKED'],
      default: 'PENDING',
    },
    attempts: { type: Number, default: 0 },
    verifiedAt: { type: Date },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

export const OTPAudit = model<IOTPAudit>('OTPAudit', OTPAuditSchema);
