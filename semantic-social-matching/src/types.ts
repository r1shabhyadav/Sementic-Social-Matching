/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface UserProfile {
  userId: number;
  categories: string[];
  interests: string[];
  activityTimestamps: string[]; // ISO Strings
  embedding: number[]; // 512-dim unit vector
  lastActivityDays: number; // Computed on the server based on current time
}

export interface MatchingParams {
  alpha: number; // Cosine similarity weight
  beta: number; // Category alignment weight
  gamma: number; // Rarity bonus weight
  delta: number; // Conflict penalty weight
  epsilon: number; // Temporal weight
}

export interface ScoreBreakdown {
  cosineSimilarity: number;
  categoryAlignment: number;
  rarityBonus: number;
  conflictPenalty: number;
  temporalWeight: number;
  weightedCosine: number;
  weightedCategory: number;
  weightedRarity: number;
  weightedConflict: number;
  weightedTemporal: number;
  finalScore: number;
}

export interface MatchReportItem {
  rank: number;
  candidateId: number;
  score: number;
  sortingScore: number; // Used for listing (either compatibility score or novelty score)
  categories: string;
  sharedInterestsCount: number;
  sharedInterests: string[];
  latestActivityDays: number;
  isDiversityInjection: boolean;
  scoreBreakdown: ScoreBreakdown;
  userProfile: Omit<UserProfile, 'embedding'>;
}

export interface RecommendationResults {
  targetUser: UserProfile;
  standardRecs: MatchReportItem[];
  customRecs: MatchReportItem[];
  diversityRecs: MatchReportItem[];
  latencies: {
    standard: number;
    custom: number;
    diversity: number;
  };
  metrics: {
    standardAvgEchoIndex: number; // Avg category alignment
    customAvgEchoIndex: number;
    diversityAvgEchoIndex: number;
    standardAvgSharedInterests: number;
    customAvgSharedInterests: number;
    diversityAvgSharedInterests: number;
  };
}
