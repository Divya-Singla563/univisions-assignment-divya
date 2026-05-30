import { Schema, model, Document } from 'mongoose';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface IRisk extends Document {
  userId: string;
  score: number;
  level: RiskLevel;
  reasons: string[];
  otpRequired: boolean;
  updatedAt: Date;
}

const RiskSchema = new Schema<IRisk>(
  {
    userId: { type: String, required: true, unique: true, index: true },
    score: { type: Number, required: true, min: 0, max: 100 },
    level: {
      type: String,
      required: true,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      default: 'LOW',
    },
    reasons: { type: [String], default: [] },
    otpRequired: { type: Boolean, default: false },
  },
  {
    timestamps: { createdAt: false, updatedAt: true },
  }
);

export const Risk = model<IRisk>('Risk', RiskSchema);
