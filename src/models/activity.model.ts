import { Schema, model, Document } from 'mongoose';

export interface IActivity extends Document {
  userId: string;
  type: string;
  ip: string;
  device: string;
  location: string;
  metadata: Record<string, any>;
  createdAt: Date;
}

const ActivitySchema = new Schema<IActivity>(
  {
    userId: { type: String, required: true, index: true },
    type: { type: String, required: true, index: true },
    ip: { type: String, required: true },
    device: { type: String, required: true },
    location: { type: String, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

export const Activity = model<IActivity>('Activity', ActivitySchema);
