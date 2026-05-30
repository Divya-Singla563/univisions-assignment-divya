import { IActivity } from '../models/activity.model';
import { IOTPAudit } from '../models/otpAudit.model';
import { IRisk, RiskLevel } from '../models/risk.model';
import logger from '../utils/logger';

export interface RiskSignalResult {
  score: number;
  level: RiskLevel;
  reasons: string[];
  otpRequired: boolean;
}

export class RiskEngine {
  public static calculateRisk(
    currentActivity: IActivity,
    history: IActivity[],
    otpAuditHistory: IOTPAudit[],
    currentRiskProfile?: IRisk | null
  ): RiskSignalResult {
    let aggregatedScore = 0;
    const reasons: string[] = [];

    const now = new Date(currentActivity.createdAt || Date.now());

    if (history.length > 0) {
      const knownDevices = new Set(history.map((a) => a.device.toLowerCase()));
      if (!knownDevices.has(currentActivity.device.toLowerCase())) {
        aggregatedScore += 20;
        reasons.push('New device detected');
      }
    }

    if (history.length > 0) {
      const knownIPs = new Set(history.map((a) => a.ip));
      if (!knownIPs.has(currentActivity.ip)) {
        aggregatedScore += 20;
        reasons.push('New IP detected');
      }
    }

    if (currentActivity.type === 'FAILED_LOGIN') {
      aggregatedScore += 30;
      reasons.push('Failed login attempt detected');
    }

    const oneMinuteAgo = new Date(now.getTime() - 60 * 1000);
    const recentActivitiesCount = history.filter((a) => new Date(a.createdAt) >= oneMinuteAgo).length + 1;
    if (recentActivitiesCount > 5) {
      aggregatedScore += 25;
      reasons.push(`High activity frequency (${recentActivitiesCount} actions within 1 minute)`);
    }

    const fifteenMinutesAgo = new Date(now.getTime() - 15 * 60 * 1000);
    const recentOtpFailures = otpAuditHistory.filter(
      (audit) =>
        new Date(audit.createdAt) >= fifteenMinutesAgo &&
        (audit.status === 'FAILED' || audit.status === 'LOCKED')
    ).length;
    if (recentOtpFailures > 0) {
      aggregatedScore += 30;
      reasons.push('Repeated OTP failures or lockout detected in the last 15 minutes');
    }

    const sensitiveTypes = ['SENSITIVE_ACTION', 'WITHDRAWAL', 'PASSWORD_RESET'];
    if (sensitiveTypes.includes(currentActivity.type.toUpperCase())) {
      const tenMinutesAgo = new Date(now.getTime() - 10 * 60 * 1000);
      const recentFailedLogin = history.some(
        (a) => a.type === 'FAILED_LOGIN' && new Date(a.createdAt) >= tenMinutesAgo
      );
      const isCurrentlySuspicious =
        currentRiskProfile &&
        (currentRiskProfile.level === 'MEDIUM' || currentRiskProfile.level === 'HIGH');

      if (recentFailedLogin || isCurrentlySuspicious) {
        aggregatedScore += 40;
        reasons.push('Sensitive action performed after suspicious behavior or elevated risk');
      }
    }

    const finalScore = Math.min(aggregatedScore, 100);

    let finalLevel: RiskLevel = 'LOW';
    if (finalScore >= 70) {
      finalLevel = 'HIGH';
    } else if (finalScore >= 35) {
      finalLevel = 'MEDIUM';
    }

    const otpRequired = finalScore >= 70;

    logger.debug(
      `Risk evaluated for user ${currentActivity.userId}: score=${finalScore}, level=${finalLevel}, otpRequired=${otpRequired}`
    );

    return {
      score: finalScore,
      level: finalLevel,
      reasons,
      otpRequired,
    };
  }
}
