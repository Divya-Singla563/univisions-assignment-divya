import mongoose from 'mongoose';
import logger from '../utils/logger';

const MONGO_URL = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/trust-signals';

export const connectDB = async (): Promise<void> => {
  try {
    mongoose.connection.on('connecting', () => {
      logger.info('Connecting to MongoDB...');
    });

    mongoose.connection.on('connected', () => {
      logger.info('MongoDB connected successfully.');
    });

    mongoose.connection.on('error', (err) => {
      logger.error('MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      logger.warn('MongoDB disconnected.');
    });

    await mongoose.connect(MONGO_URL);
  } catch (error) {
    logger.error('Failed to connect to MongoDB on startup. Connection will automatically retry in the background...', error);
  }
};

export const disconnectDB = async (): Promise<void> => {
  try {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected cleanly.');
  } catch (error) {
    logger.error('Error during MongoDB disconnection:', error);
  }
};
