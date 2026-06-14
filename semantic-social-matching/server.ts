/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import { performance } from "perf_hooks";
import { createServer as createViteServer } from "vite";
import { UserProfile, MatchingParams, MatchReportItem, RecommendationResults } from "./src/types.js";

// Ensure ESM paths can resolve
const PORT = 3000;

// Deterministic seedable random number generator (Mulberry32)
function createRandom(seed: number) {
  let t = seed;
  return function() {
    t = (t + 0x6d2b79f5) | 0;
    let h = Math.imul(t ^ (t >>> 15), 1 | t);
    h = (h + Math.imul(h ^ (h >>> 7), 61 | h)) ^ h;
    return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
  };
}

// Box-Muller transform for normal distribution
function randomNormal(rng: () => number) {
  const u = 1 - rng();
  const v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

// Global engine configuration and populated network
let globalUsers: UserProfile[] = [];
let networkInstance: SemanticSocialNetwork | null = null;
const DEFAULT_SEED = 2026;

function initializeSyntheticPopulation(numUsers: number = 1000, seed: number = DEFAULT_SEED) {
  const rng = createRandom(seed);
  const categories = ["STEM", "Arts", "Humanities", "Business", "Health", "Gaming"];
  const interestNodes = [
    "quantum_computing", "behavioral_economics", "digital_painting", "sustainability",
    "metaphysics", "bioinformatics", "ethnomusicology", "urban_design",
    "data_privacy", "neuroaesthetics", "astrophysics", "creative_writing",
    "environmental_policy", "robotics", "classical_literature", "entrepreneurship",
    "medical_imaging", "interactive_media", "cognitive_architecture", "philosophy_of_science",
    "systems_biology", "industrial_design", "behavioral_health", "cryptography",
    "game_theory", "digital_humanities", "synthetic_biology", "financial_analytics",
    "urban_ecology", "augmented_reality"
  ];

  const pop: UserProfile[] = [];
  const now = new Date();

  for (let userId = 0; userId < numUsers; userId++) {
    // 512-dim embedding (Gaussian standard normalized unit vector)
    const embedding: number[] = [];
    let l2norm = 0;
    for (let i = 0; i < 512; i++) {
      const val = randomNormal(rng);
      embedding.push(val);
      l2norm += val * val;
    }
    l2norm = Math.sqrt(l2norm) + 1e-12;
    for (let i = 0; i < 512; i++) {
      embedding[i] /= l2norm;
    }

    // Assign categories (1 or 2, seeded)
    const numCats = rng() < 0.5 ? 1 : 2;
    const shuffledCats = [...categories].sort(() => rng() - 0.5);
    const chosenCategories = shuffledCats.slice(0, numCats);

    // Assign fine-grained interest nodes (4 to 8, seeded)
    const numInterests = Math.floor(rng() * 5) + 4; // 4 to 8
    const shuffledInterests = [...interestNodes].sort(() => rng() - 0.5);
    const chosenInterests = shuffledInterests.slice(0, numInterests);

    // Generate activity temporal ledger (5 to 15 interactions, exponential decay)
    const interactionCount = Math.floor(rng() * 11) + 5;
    const activityTimestamps: string[] = [];
    for (let j = 0; j < interactionCount; j++) {
      const daysAgo = -Math.log(1 - rng()) * 30.0; // Mean = 30 days
      const eventTime = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
      activityTimestamps.push(eventTime.toISOString());
    }
    activityTimestamps.sort((a, b) => new Date(b).getTime() - new Date(a).getTime());

    const latestTimestamp = new Date(activityTimestamps[0]);
    const lastActivityDays = Math.max(0, (now.getTime() - latestTimestamp.getTime()) / (24 * 60 * 60 * 1000));

    pop.push({
      userId,
      embedding,
      categories: chosenCategories,
      interests: chosenInterests,
      activityTimestamps,
      lastActivityDays
    });
  }

  globalUsers = pop;
  networkInstance = new SemanticSocialNetwork(globalUsers);
}

class SemanticSocialNetwork {
  users: Map<number, UserProfile>;
  alpha: number;
  beta: number;
  gamma: number;
  delta: number;
  epsilon: number;
  idfScores: Map<string, number>;
  categoryExclusives: Set<string>;

  constructor(
    users: UserProfile[],
    alpha = 0.55,
    beta = 0.20,
    gamma = 0.15,
    delta = 0.12,
    epsilon = 0.10
  ) {
    this.users = new Map(users.map(u => [u.userId, u]));
    this.alpha = alpha;
    this.beta = beta;
    this.gamma = gamma;
    this.delta = delta;
    this.epsilon = epsilon;
    this.idfScores = this.computeIdfScores();
    this.categoryExclusives = new Set([
      "STEM:Arts", "Arts:STEM",
      "Business:Humanities", "Humanities:Business",
      "Health:Gaming", "Gaming:Health"
    ]);
  }

  updateWeights(params: MatchingParams) {
    this.alpha = params.alpha;
    this.beta = params.beta;
    this.gamma = params.gamma;
    this.delta = params.delta;
    this.epsilon = params.epsilon;
  }

  computeIdfScores(): Map<string, number> {
    const documentCounts = new Map<string, number>();
    const totalDocuments = this.users.size;

    for (const user of this.users.values()) {
      for (const interest of user.interests) {
        documentCounts.set(interest, (documentCounts.get(interest) || 0) + 1);
      }
    }

    const idf = new Map<string, number>();
    for (const [interest, count] of documentCounts.entries()) {
      const score = Math.log((1 + totalDocuments) / (1 + count)) + 1.0;
      idf.set(interest, score);
    }
    return idf;
  }

  jaccard(setA: Set<string>, setB: Set<string>): number {
    if (setA.size === 0 || setB.size === 0) return 0.0;
    let intersection = 0;
    for (const val of setA) {
      if (setB.has(val)) intersection++;
    }
    const union = setA.size + setB.size - intersection;
    return intersection / union;
  }

  getCategoryAlignment(userA: UserProfile, userB: UserProfile): number {
    return this.jaccard(new Set(userA.categories), new Set(userB.categories));
  }

  getRarityBonus(userA: UserProfile, userB: UserProfile): number {
    const setA = new Set(userA.interests);
    const shared: string[] = [];
    for (const intB of userB.interests) {
      if (setA.has(intB)) {
        shared.push(intB);
      }
    }
    if (shared.length === 0) return 0.0;
    let sumIdf = 0;
    for (const interest of shared) {
      sumIdf += this.idfScores.get(interest) || 0.0;
    }
    return sumIdf / shared.length;
  }

  getConflictPenalty(userA: UserProfile, userB: UserProfile): number {
    const catJaccard = this.getCategoryAlignment(userA, userB);
    const intJaccard = this.jaccard(new Set(userA.interests), new Set(userB.interests));

    let explicitConflict = false;
    for (const catA of userA.categories) {
      for (const catB of userB.categories) {
        if (this.categoryExclusives.has(`${catA}:${catB}`)) {
          explicitConflict = true;
          break;
        }
      }
      if (explicitConflict) break;
    }

    if (explicitConflict) {
      return 0.9;
    }

    if (catJaccard === 0.0 && intJaccard < 0.12) {
      return 0.75 + 0.25 * (1.0 - intJaccard);
    }

    return 0.25 * (1.0 - catJaccard) * (1.0 - intJaccard);
  }

  getTemporalWeight(userA: UserProfile, userB: UserProfile): number {
    const weightA = Math.exp(-userA.lastActivityDays / 45.0);
    const weightB = Math.exp(-userB.lastActivityDays / 45.0);
    return (weightA + weightB) / 2.0;
  }

  getCosineSimilarity(userA: UserProfile, userB: UserProfile): number {
    let dot = 0;
    for (let i = 0; i < 512; i++) {
      dot += userA.embedding[i] * userB.embedding[i];
    }
    return dot;
  }

  computeScoreBreakdown(userA: UserProfile, userB: UserProfile): any {
    const cosineSimilarity = this.getCosineSimilarity(userA, userB);
    const categoryAlignment = this.getCategoryAlignment(userA, userB);
    const rarityBonus = this.getRarityBonus(userA, userB);
    const conflictPenalty = this.getConflictPenalty(userA, userB);
    const temporalWeight = this.getTemporalWeight(userA, userB);

    const weightedCosine = this.alpha * cosineSimilarity;
    const weightedCategory = this.beta * categoryAlignment;
    const weightedRarity = this.gamma * rarityBonus;
    const weightedConflict = this.delta * conflictPenalty;
    const weightedTemporal = this.epsilon * temporalWeight;

    const finalScore = weightedCosine + weightedCategory + weightedRarity - weightedConflict + weightedTemporal;

    return {
      cosineSimilarity,
      categoryAlignment,
      rarityBonus,
      conflictPenalty,
      temporalWeight,
      weightedCosine,
      weightedCategory,
      weightedRarity,
      weightedConflict,
      weightedTemporal,
      finalScore
    };
  }

  inferMatches(targetUserId: number, topK = 10, includeDiversity = true): MatchReportItem[] {
    const targetUser = this.users.get(targetUserId);
    if (!targetUser) return [];

    const recommendations: MatchReportItem[] = [];

    for (const [candidateId, candidate] of this.users.entries()) {
      if (candidateId === targetUserId) continue;

      const breakdown = this.computeScoreBreakdown(targetUser, candidate);
      const setA = new Set(targetUser.interests);
      const sharedInterests = candidate.interests.filter(int => setA.has(int));

      recommendations.push({
        rank: 0,
        candidateId,
        score: breakdown.finalScore,
        sortingScore: breakdown.finalScore,
        categories: [...candidate.categories].sort().join(", "),
        sharedInterestsCount: sharedInterests.length,
        sharedInterests,
        latestActivityDays: candidate.lastActivityDays,
        isDiversityInjection: false,
        scoreBreakdown: breakdown,
        userProfile: {
          userId: candidate.userId,
          categories: candidate.categories,
          interests: candidate.interests,
          activityTimestamps: candidate.activityTimestamps,
          lastActivityDays: candidate.lastActivityDays
        }
      });
    }

    recommendations.sort((a, b) => b.score - a.score);
    let finalRecs = recommendations.slice(0, topK);

    if (includeDiversity && topK >= 10) {
      finalRecs = this.injectDiversity(targetUser, finalRecs, recommendations);
    }

    finalRecs.forEach((rec, idx) => {
      rec.rank = idx + 1;
    });

    return finalRecs;
  }

  standardCosineRecommendations(targetUserId: number, topK = 10): MatchReportItem[] {
    const targetUser = this.users.get(targetUserId);
    if (!targetUser) return [];

    const scores: MatchReportItem[] = [];

    for (const [candidateId, candidate] of this.users.entries()) {
      if (candidateId === targetUserId) continue;

      const cosineSim = this.getCosineSimilarity(targetUser, candidate);
      const breakdown = this.computeScoreBreakdown(targetUser, candidate);
      const setA = new Set(targetUser.interests);
      const sharedInterests = candidate.interests.filter(int => setA.has(int));

      scores.push({
        rank: 0,
        candidateId,
        score: cosineSim,
        sortingScore: cosineSim,
        categories: [...candidate.categories].sort().join(", "),
        sharedInterestsCount: sharedInterests.length,
        sharedInterests,
        latestActivityDays: candidate.lastActivityDays,
        isDiversityInjection: false,
        scoreBreakdown: breakdown,
        userProfile: {
          userId: candidate.userId,
          categories: candidate.categories,
          interests: candidate.interests,
          activityTimestamps: candidate.activityTimestamps,
          lastActivityDays: candidate.lastActivityDays
        }
      });
    }

    scores.sort((a, b) => b.score - a.score);
    const topScores = scores.slice(0, topK);
    topScores.forEach((s, idx) => {
      s.rank = idx + 1;
    });
    return topScores;
  }

  injectDiversity(
    targetUser: UserProfile,
    topRecommendations: MatchReportItem[],
    allRecommendations: MatchReportItem[],
    replacementFraction = 0.10
  ): MatchReportItem[] {
    if (topRecommendations.length === 0) return topRecommendations;

    const replaceCount = Math.max(1, Math.ceil(topRecommendations.length * replacementFraction));
    const reservedIds = new Set(topRecommendations.map(r => r.candidateId));

    const candidates: MatchReportItem[] = [];
    for (const rec of allRecommendations) {
      if (rec.candidateId === targetUser.userId || reservedIds.has(rec.candidateId)) {
        continue;
      }
      const candidateProfile = this.users.get(rec.candidateId);
      if (!candidateProfile) continue;

      const catAlignment = this.getCategoryAlignment(targetUser, candidateProfile);
      if (catAlignment > 0.0) continue; // Must be cross-disciplinary anomaly (no category overlap)

      const cosineSim = this.getCosineSimilarity(targetUser, candidateProfile);
      const rarityBonus = this.getRarityBonus(targetUser, candidateProfile);

      const noveltyScore = 1.0 - catAlignment + 0.2 * cosineSim + 0.5 * rarityBonus;

      candidates.push({
        ...rec,
        sortingScore: noveltyScore,
        isDiversityInjection: true
      });
    }

    candidates.sort((a, b) => b.sortingScore - a.sortingScore);
    const replacements = candidates.slice(0, replaceCount);

    if (replacements.length === 0) {
      return topRecommendations;
    }

    const remaining = topRecommendations.slice(0, topRecommendations.length - replaceCount);
    const combined = [...remaining, ...replacements];

    combined.sort((a, b) => b.sortingScore - a.sortingScore);
    return combined;
  }
}

// Initialize on server run
initializeSyntheticPopulation(1000, DEFAULT_SEED);

async function startServer() {
  const app = express();
  app.use(express.json());

  // API Router setup
  // 1. Get stats and simple users list for the dropdown
  app.get("/api/users", (req, res) => {
    try {
      const summary = globalUsers.map(u => ({
        userId: u.userId,
        categories: u.categories,
        interests: u.interests,
        lastActivityDays: u.lastActivityDays
      }));
      res.json({
        totalUsers: globalUsers.length,
        users: summary
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 2. Details of a specific user
  app.get("/api/user/:id", (req, res) => {
    try {
      const userId = parseInt(req.params.id, 10);
      const user = globalUsers.find(u => u.userId === userId);
      if (!user) {
        return res.status(404).json({ error: "User profile not found." });
      }
      res.json(user);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 3. Compute dynamic matching comparison reports
  app.post("/api/matches", (req, res) => {
    try {
      const {
        targetUserId,
        topK = 12,
        alpha = 0.55,
        beta = 0.20,
        gamma = 0.15,
        delta = 0.12,
        epsilon = 0.10
      } = req.body;

      const parsedTargetId = parseInt(targetUserId, 10);
      const targetUser = globalUsers.find(u => u.userId === parsedTargetId);
      if (!targetUser) {
        return res.status(404).json({ error: `Target user ID ${targetUserId} not found.` });
      }

      if (!networkInstance) {
        networkInstance = new SemanticSocialNetwork(globalUsers);
      }

      // Update weights based on current sliders
      networkInstance.updateWeights({ alpha, beta, gamma, delta, epsilon });

      // Run algorithms with microsecond-level metrics
      const t0 = performance.now();
      const standardRecs = networkInstance.standardCosineRecommendations(parsedTargetId, topK);
      const t1 = performance.now();

      const customRecs = networkInstance.inferMatches(parsedTargetId, topK, false);
      const t2 = performance.now();

      const diversityRecs = networkInstance.inferMatches(parsedTargetId, topK, true);
      const t3 = performance.now();

      const latencies = {
        standard: parseFloat((t1 - t0).toFixed(3)),
        custom: parseFloat((t2 - t1).toFixed(3)),
        diversity: parseFloat((t3 - t2).toFixed(3))
      };

      // Compute echo chamber indexes (Average Category Alignment Jaccard) & Avg Shared Interests Count
      const avgCategoryAlignment = (list: MatchReportItem[]) => {
        if (list.length === 0) return 0;
        const sum = list.reduce((acc, item) => acc + item.scoreBreakdown.categoryAlignment, 0);
        return parseFloat((sum / list.length).toFixed(4));
      };

      const avgSharedInterests = (list: MatchReportItem[]) => {
        if (list.length === 0) return 0;
        const sum = list.reduce((acc, item) => acc + item.sharedInterestsCount, 0);
        return parseFloat((sum / list.length).toFixed(2));
      };

      const metrics = {
        standardAvgEchoIndex: avgCategoryAlignment(standardRecs),
        customAvgEchoIndex: avgCategoryAlignment(customRecs),
        diversityAvgEchoIndex: avgCategoryAlignment(diversityRecs),
        standardAvgSharedInterests: avgSharedInterests(standardRecs),
        customAvgSharedInterests: avgSharedInterests(customRecs),
        diversityAvgSharedInterests: avgSharedInterests(diversityRecs)
      };

      const payload: RecommendationResults = {
        targetUser,
        standardRecs,
        customRecs,
        diversityRecs,
        latencies,
        metrics
      };

      res.json(payload);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 4. Regenerate synthetic population with custom properties
  app.post("/api/regenerate", (req, res) => {
    try {
      const { numUsers = 1000, seed = DEFAULT_SEED } = req.body;
      const sizeStr = parseInt(numUsers, 10);
      const seedStr = parseInt(seed, 10);

      initializeSyntheticPopulation(sizeStr, seedStr);
      res.json({
        success: true,
        message: `Synthetic database successfully regenerated with ${sizeStr} users. (Seed: ${seedStr})`,
        totalUsers: globalUsers.length
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Serve static files / Vite middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    // SPA Fallback
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[OK] Server running on http://localhost:${PORT} in env: ${process.env.NODE_ENV || 'development'}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server", err);
});
