/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";

const DEFAULT_SEED = 2026;
import { 
  Users, 
  Layers, 
  Sparkles, 
  Settings2, 
  Flame, 
  Clock, 
  HelpCircle, 
  Shuffle, 
  Search, 
  Cpu, 
  TrendingUp, 
  Activity, 
  Info, 
  X, 
  RefreshCw, 
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Compass
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { UserProfile, MatchingParams, MatchReportItem, RecommendationResults } from "./types.js";

export default function App() {
  // DB State
  const [usersList, setUsersList] = useState<Omit<UserProfile, 'embedding'>[]>([]);
  const [loadingDb, setLoadingDb] = useState(true);
  const [dbStats, setDbStats] = useState({ totalUsers: 0 });
  const [dbSeed, setDbSeed] = useState(2026);
  const [dbSize, setDbSize] = useState(1000);
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Selector / Filter States
  const [targetUserId, setTargetUserId] = useState<number>(17);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState("ALL");
  const [showSeedDropdown, setShowSeedDropdown] = useState(false);

  // Hyperparameters
  const [params, setParams] = useState<MatchingParams>({
    alpha: 0.55,   // Cosine
    beta: 0.20,    // Category
    gamma: 0.15,   // Interest rarity
    delta: 0.12,   // Conflict penalty
    epsilon: 0.10  // Temporal weight
  });
  
  const [topK, setTopK] = useState<number>(12);

  // Results State
  const [results, setResults] = useState<RecommendationResults | null>(null);
  const [isComputing, setIsComputing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // UI Selection State (e.g. for dynamic decomposition breakdown)
  const [selectedCandidate, setSelectedCandidate] = useState<MatchReportItem | null>(null);
  const [activeTab, setActiveTab] = useState<"sideBySide" | "standard" | "custom" | "diversity">("sideBySide");
  const [showFormulaInfo, setShowFormulaInfo] = useState(false);

  // Pre-configured category list
  const categories = ["ALL", "STEM", "Arts", "Humanities", "Business", "Health", "Gaming"];

  // Fetch initial base list of user profiles
  useEffect(() => {
    fetchUsers();
  }, []);

  // Fetch matching recommendations whenever targets or parameters alter
  useEffect(() => {
    if (usersList.length > 0) {
      computeMatches();
    }
  }, [targetUserId, params, topK, usersList]);

  const fetchUsers = async () => {
    setLoadingDb(true);
    try {
      const res = await fetch("/api/users");
      const data = await res.json();
      if (data.users) {
        setUsersList(data.users);
        setDbStats({ totalUsers: data.totalUsers });
        
        // Ensure starting target user exists
        const exists = data.users.some((u: any) => u.userId === targetUserId);
        if (!exists && data.users.length > 0) {
          setTargetUserId(data.users[0].userId);
        }
      }
    } catch (err: any) {
      console.error("Error loading mock database users", err);
      setFetchError("Failed to communicate with semantic backend.");
    } finally {
      setLoadingDb(false);
    }
  };

  const computeMatches = async () => {
    setIsComputing(true);
    setFetchError(null);
    try {
      const res = await fetch("/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId,
          topK,
          ...params
        })
      });
      const data = await res.json();
      if (res.ok) {
        setResults(data);
        // If an open breakdown is active, refresh its stats from the updated payload
        if (selectedCandidate) {
          const updatedCandidate = 
            data.customRecs.find((c: any) => c.candidateId === selectedCandidate.candidateId) ||
            data.diversityRecs.find((c: any) => c.candidateId === selectedCandidate.candidateId) ||
            data.standardRecs.find((c: any) => c.candidateId === selectedCandidate.candidateId);
          if (updatedCandidate) {
            setSelectedCandidate(updatedCandidate);
          }
        }
      } else {
        setFetchError(data.error || "Failed to retrieve matching reports.");
      }
    } catch (err: any) {
      console.error("Error computing matches", err);
      setFetchError("Compute error. Check express connection.");
    } finally {
      setIsComputing(false);
    }
  };

  const handleRegenerateDb = async () => {
    setIsRegenerating(true);
    setShowSeedDropdown(false);
    try {
      const res = await fetch("/api/regenerate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          numUsers: dbSize,
          seed: dbSeed
        })
      });
      const data = await res.json();
      if (res.ok) {
        // Success
        await fetchUsers();
      }
    } catch (err) {
      console.error("Failed model regeneration", err);
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleResetWeights = () => {
    setParams({
      alpha: 0.55,
      beta: 0.20,
      gamma: 0.15,
      delta: 0.12,
      epsilon: 0.10
    });
  };

  // Filtered and searched user profiles to populate selection list
  const filteredUsers = usersList.filter(user => {
    const matchesSearch = user.userId.toString().includes(searchQuery) || 
      user.interests.some(i => i.toLowerCase().includes(searchQuery.toLowerCase()));
    
    if (selectedCategoryFilter === "ALL") return matchesSearch;
    return matchesSearch && user.categories.includes(selectedCategoryFilter);
  });

  const getTargetUserFullRef = (): Omit<UserProfile, 'embedding'> | undefined => {
    return usersList.find(u => u.userId === targetUserId);
  };

  const targetUser = getTargetUserFullRef();

  // Custom text summary helper to explain exact matches to laypeople
  const getMatchHighlightSentence = (item: MatchReportItem) => {
    const brk = item.scoreBreakdown;
    const details = [];

    if (brk.cosineSimilarity > 0.6) {
      details.push("has highly aligned cognitive interest embeddings");
    } else if (brk.cosineSimilarity > 0.3) {
      details.push("shares reasonable overall semantic compatibility");
    } else {
      details.push("originates from distinct cognitive fields");
    }

    if (item.sharedInterestsCount > 0) {
      details.push(`shares specialized interest in [${item.sharedInterests.slice(0, 2).join(", ")}]`);
    }

    if (brk.conflictPenalty > 0.4) {
      details.push("carries highly divergent category backgrounds (explicit friction penalty)");
    } else if (brk.conflictPenalty > 0) {
      details.push("experiences minor domain divergence guidelines");
    }

    if (item.latestActivityDays < 15) {
      details.push("is highly active recently");
    }

    return `This connection ${details.slice(0, 3).join(", and ")}.`;
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased selection:bg-indigo-500 selection:text-white flex flex-col">
      {/* HEADER SECTION */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 text-white p-2.5 rounded-xl flex items-center justify-center shadow-md shadow-indigo-200">
            <Cpu className="w-6 h-6 animate-pulse" id="header-logo" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
              Semantic Social Matching Dashboard
              <span className="text-xs bg-indigo-50 text-indigo-700 font-medium px-2 py-0.5 rounded-full border border-indigo-100">
                MVP Engine v1.0
              </span>
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              Multi-Factor Hybrid Matching vs. Vector Embeddings Baseline & Anti-Echo Chamber Diversity Routing
            </p>
          </div>
        </div>

        {/* Database Stats Badge & Control */}
        <div className="flex items-center gap-4">
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold leading-none">DATABASE</div>
              <div className="text-xs font-semibold text-slate-700">
                {isRegenerating ? "Regenerating..." : `${dbStats.totalUsers.toLocaleString()} Profiles`}
              </div>
            </div>
            <button
              onClick={() => setShowSeedDropdown(!showSeedDropdown)}
              className="ml-1 p-1 hover:bg-slate-200 rounded text-slate-500 transition-colors"
              title="Database management"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={computeMatches}
            disabled={isComputing || loadingDb}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-medium text-xs px-4 py-2 rounded-lg transition-all flex items-center gap-2 shadow-sm"
          >
            {isComputing ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Activity className="w-3.5 h-3.5" />
            )}
            Run Inferences
          </button>
        </div>
      </header>

      {/* Database Setup Dropdown (Popover) */}
      <AnimatePresence>
        {showSeedDropdown && (
          <motion.div 
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mx-6 mt-2 p-5 bg-white border border-slate-200 rounded-xl shadow-lg flex flex-wrap gap-6 items-end justify-between z-30 relative"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-1 flex items-center gap-1.5">
                <Shuffle className="w-4 h-4 text-slate-500" />
                Configure Synthetic Population Generator
              </h3>
              <p className="text-xs text-slate-500 max-w-lg">
                Adjust database scale and initialization seed. The system leverages sea-level Gaussian distributions and exponential activity models deterministically.
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Random state seed</label>
                <input
                  type="number"
                  value={dbSeed}
                  onChange={(e) => setDbSeed(Math.max(1, parseInt(e.target.value) || DEFAULT_SEED))}
                  className="bg-slate-50 border border-slate-200 text-xs px-3 py-1.5 rounded-lg focus:outline-indigo-500 w-32 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Population size</label>
                <select
                  value={dbSize}
                  onChange={(e) => setDbSize(parseInt(e.target.value) || 1000)}
                  className="bg-slate-50 border border-slate-200 text-xs px-3 py-1.5 rounded-lg focus:outline-indigo-500 w-36 font-semibold"
                >
                  <option value={100}>100 Profiles</option>
                  <option value={500}>500 Profiles</option>
                  <option value={1000}>1000 Profiles (Std)</option>
                  <option value={1500}>1500 Profiles</option>
                </select>
              </div>
              <button
                onClick={handleRegenerateDb}
                disabled={isRegenerating}
                className="bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs px-4 py-2 rounded-lg transition-colors flex items-center gap-2 h-9"
              >
                {isRegenerating ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  "Regenerate Population"
                )}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {fetchError && (
        <div className="mx-6 mt-4 p-4 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-500" />
          <span className="font-medium">{fetchError}</span>
        </div>
      )}

      {/* DASHBOARD LAYOUT GRID */}
      {loadingDb ? (
        <div className="flex-1 flex flex-col items-center justify-center p-12">
          <RefreshCw className="w-10 h-10 text-indigo-600 animate-spin mb-4" />
          <p className="text-sm text-slate-500 font-medium">Initializing synthetic population metadata...</p>
        </div>
      ) : (
        <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0">
          
          {/* COLUMN 1: CONTROLS & SELECTORS (3/12 cols) */}
          <section className="lg:col-span-3 flex flex-col gap-6">
            
            {/* TARGET ACCOUNT CARD */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3 text-slate-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">TARGET USER DETAILS</span>
                <Users className="w-4 h-4" />
              </div>

              {targetUser ? (
                <div className="flex flex-col">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 bg-indigo-100 text-indigo-700 rounded-xl font-bold flex items-center justify-center text-lg">
                      #{targetUser.userId}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-800">User Profile (Core)</div>
                      <div className="text-xs text-indigo-600 font-semibold flex items-center gap-1.5 mt-0.5">
                        <Flame className="w-3 h-3" />
                        {targetUser.lastActivityDays < 15 
                          ? "Highly Active Member" 
                          : targetUser.lastActivityDays < 45 
                          ? "Dormant Activity" 
                          : "Expired Engagement"}
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-3.5 text-xs">
                    {/* Domain Categories */}
                    <div>
                      <span className="text-slate-400 text-[10px] font-bold block uppercase mb-1">Affiliated Domains</span>
                      <div className="flex flex-wrap gap-1">
                        {targetUser.categories.map((cat) => (
                          <span 
                            key={cat} 
                            className="bg-slate-100 border border-slate-200 px-2.5 py-0.5 rounded-md font-semibold text-slate-700"
                          >
                            {cat}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Fine-grained Interest Nodes */}
                    <div>
                      <span className="text-slate-400 text-[10px] font-bold block uppercase mb-1">Niche Cognitive Interests</span>
                      <div className="flex flex-wrap gap-1 leading-normal max-h-28 overflow-y-auto pr-1">
                        {targetUser.interests.map((int) => (
                          <span 
                            key={int} 
                            className="bg-indigo-50 border border-indigo-100 text-[11px] font-medium text-indigo-700 px-2 py-0.5 rounded-full"
                          >
                            {int.replace('_', ' ')}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Simple temporal line */}
                    <div className="pt-2 border-t border-slate-100 flex justify-between text-[11px] text-slate-500 font-medium">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        Last Activity:
                      </span>
                      <span className="font-bold text-slate-700">
                        {targetUser.lastActivityDays.toFixed(1)} Days Ago
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-500 italic">No user profile selected.</div>
              )}
            </div>

            {/* SELECTION SEARCH COMBOBOX */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 flex flex-col shrink-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-3">SELECT TARGET PROFILE</div>
              
              {/* Category selector pill bar */}
              <div className="flex flex-wrap gap-1 mb-3">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategoryFilter(cat)}
                    className={`text-[10px] font-bold px-2 py-1 rounded transition-colors ${
                      selectedCategoryFilter === cat 
                        ? "bg-indigo-600 text-white" 
                        : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Dynamic search input box */}
              <div className="relative mb-3">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="ID or interest keyword..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full text-xs font-semibold pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500 focus:bg-white"
                />
              </div>

              {/* Scrollable List of selection items */}
              <div className="max-h-[170px] overflow-y-auto border border-slate-100 rounded-lg divide-y divide-slate-100 bg-slate-50" id="user-selection-list">
                {filteredUsers.length > 0 ? (
                  filteredUsers.map((u) => (
                    <button
                      key={u.userId}
                      onClick={() => setTargetUserId(u.userId)}
                      className={`w-full text-left p-2.5 transition-colors flex items-center justify-between text-xs ${
                        targetUserId === u.userId 
                          ? "bg-indigo-50/80 font-bold border-l-2 border-indigo-600" 
                          : "hover:bg-white text-slate-600"
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-slate-400">#{u.userId}</span>
                        <span className="text-[11px] font-medium text-slate-500 truncate max-w-[130px]">
                          {u.categories.join(" & ")}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                        {u.interests.length} nodes
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="p-3 text-xs italic text-slate-400 text-center">
                    No matching profiles found
                  </div>
                )}
              </div>
            </div>

            {/* TUNING COEFFICIENTS CONSOLE */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-5 flex flex-col flex-1 min-h-[350px]">
              <div className="flex items-center justify-between mb-4">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">HYPERPARAMETER TUNING</div>
                <button
                  onClick={handleResetWeights}
                  className="text-[10px] text-indigo-600 font-bold hover:underline"
                >
                  Reset Std Defaults
                </button>
              </div>

              {/* Slider list */}
              <div className="space-y-4 flex-1">
                {/* Alpha Slider */}
                <div>
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="font-bold text-slate-700 flex items-center gap-1">
                      Semantic Similarity <span className="text-[11px] text-indigo-600 font-mono">(&alpha;)</span>
                    </span>
                    <span className="font-mono font-bold bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                      {params.alpha.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range" min="0" max="1" step="0.05"
                    value={params.alpha}
                    onChange={(e) => setParams({ ...params, alpha: parseFloat(e.target.value) })}
                    className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                  />
                  <span className="text-[10px] text-slate-400 block mt-0.5">Embedding vector space linear mapping</span>
                </div>

                {/* Beta Slider */}
                <div>
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="font-bold text-slate-700 flex items-center gap-1">
                      Domain Overlap <span className="text-[11px] text-indigo-600 font-mono">(&beta;)</span>
                    </span>
                    <span className="font-mono font-bold bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                      {params.beta.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range" min="0" max="1" step="0.05"
                    value={params.beta}
                    onChange={(e) => setParams({ ...params, beta: parseFloat(e.target.value) })}
                    className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                  />
                  <span className="text-[10px] text-slate-400 block mt-0.5">Jaccard coefficient across discipline tags</span>
                </div>

                {/* Gamma Slider */}
                <div>
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="font-bold text-slate-700 flex items-center gap-1">
                      Specialty Match <span className="text-[11px] text-indigo-600 font-mono">(&gamma;)</span>
                    </span>
                    <span className="font-mono font-bold bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                      {params.gamma.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range" min="0" max="1" step="0.05"
                    value={params.gamma}
                    onChange={(e) => setParams({ ...params, gamma: parseFloat(e.target.value) })}
                    className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                  />
                  <span className="text-[10px] text-slate-400 block mt-0.5">Inverse document frequency (IDF) specialty bonus</span>
                </div>

                {/* Delta Slider */}
                <div>
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="font-bold text-slate-700 flex items-center gap-1 text-rose-700">
                      Polarization Penalty <span className="text-[11px] text-rose-600 font-mono">(&delta;)</span>
                    </span>
                    <span className="font-mono font-bold bg-rose-50 px-1.5 py-0.5 rounded text-[11px] text-rose-700">
                      {params.delta.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range" min="0" max="1" step="0.05"
                    value={params.delta}
                    onChange={(e) => setParams({ ...params, delta: parseFloat(e.target.value) })}
                    className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-rose-600"
                  />
                  <span className="text-[10px] text-slate-400 block mt-0.5">Penalty score for mutually exclusive fields</span>
                </div>

                {/* Epsilon Slider */}
                <div>
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="font-bold text-slate-700 flex items-center gap-1">
                      Temporal Decay <span className="text-[11px] text-indigo-600 font-mono">(&epsilon;)</span>
                    </span>
                    <span className="font-mono font-bold bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                      {params.epsilon.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range" min="0" max="1" step="0.05"
                    value={params.epsilon}
                    onChange={(e) => setParams({ ...params, epsilon: parseFloat(e.target.value) })}
                    className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                  />
                  <span className="text-[10px] text-slate-400 block mt-0.5">Exponential recency weight (45-day half-life)</span>
                </div>

                {/* Top-K Selection */}
                <div className="pt-2 border-t border-slate-100">
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="font-semibold text-slate-600">Recommendations Feed Cohort (K)</span>
                    <span className="font-mono font-bold text-slate-800">{topK} recommendations</span>
                  </div>
                  <select
                    value={topK}
                    onChange={(e) => setTopK(parseInt(e.target.value) || 12)}
                    className="w-full text-xs font-semibold px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-500"
                  >
                    <option value={8}>8 connections</option>
                    <option value={10}>10 connections (Standard)</option>
                    <option value={12}>12 connections (Rich)</option>
                    <option value={16}>16 connections</option>
                  </select>
                </div>
              </div>

              {/* Informative Formula Overlay Trigger */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5" />
                  Factor Math Formula
                </span>
                <button
                  type="button"
                  onClick={() => setShowFormulaInfo(!showFormulaInfo)}
                  className="text-indigo-600 font-semibold hover:underline"
                >
                  View Details
                </button>
              </div>
            </div>

          </section>

          {/* COLUMN 2: TABULAR OUTPUTS & GRAPHIC REPORTS (9/12 cols) */}
          <section className="lg:col-span-9 flex flex-col gap-6">

            {/* DYNAMIC PERFORMANCE & METRIC TILES */}
            {results && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                
                {/* 1. Vector Cosine */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-20 h-20 -mr-6 -mt-6 bg-slate-50 rounded-full flex items-center justify-center border border-slate-100/50" />
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-2.5 h-2.5 bg-slate-400 rounded-full" />
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">STANDARD COSINE BASELINE</span>
                  </div>
                  <div className="flex items-baseline justify-between mb-3">
                    <span className="text-xl font-bold text-slate-800">Vector Search</span>
                    <span className="text-xs font-semibold text-slate-500">{results.latencies.standard.toFixed(3)} ms</span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-slate-400">Echo Chamber Index:</span>
                        <span className="font-bold text-rose-600">{(results.metrics.standardAvgEchoIndex * 100).toFixed(1)}%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                        <div 
                          className="bg-rose-500 h-full transition-all duration-500" 
                          style={{ width: `${Math.min(100, results.metrics.standardAvgEchoIndex * 100)}%` }} 
                        />
                      </div>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Shared Interests:</span>
                      <span className="font-bold text-slate-700">{results.metrics.standardAvgSharedInterests} average</span>
                    </div>
                  </div>
                </div>

                {/* 2. Custom Matching */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-20 h-20 -mr-6 -mt-6 bg-indigo-50/30 rounded-full flex items-center justify-center border border-indigo-100/20" />
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-2.5 h-2.5 bg-indigo-600 rounded-full animate-ping" />
                    <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-wider">COGNITIVE MULTI-FACTOR MATCH</span>
                  </div>
                  <div className="flex items-baseline justify-between mb-3">
                    <span className="text-xl font-bold text-slate-800">Hybrid Search</span>
                    <span className="text-xs font-semibold text-indigo-600 font-mono">{results.latencies.custom.toFixed(3)} ms</span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-slate-400">Echo Chamber Index:</span>
                        <span className="font-bold text-indigo-600">{(results.metrics.customAvgEchoIndex * 100).toFixed(1)}%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                        <div 
                          className="bg-indigo-600 h-full transition-all duration-500" 
                          style={{ width: `${Math.min(100, results.metrics.customAvgEchoIndex * 100)}%` }} 
                        />
                      </div>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Shared Interests:</span>
                      <span className="font-bold text-slate-700">{results.metrics.customAvgSharedInterests} average</span>
                    </div>
                  </div>
                </div>

                {/* 3. Anti Echo Chamber */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-20 h-20 -mr-6 -mt-6 bg-emerald-50/30 rounded-full flex items-center justify-center border border-emerald-100/20" />
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full" />
                    <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">ANTI-ECHO CHAMBER RATING</span>
                  </div>
                  <div className="flex items-baseline justify-between mb-3">
                    <span className="text-xl font-bold text-slate-800">Diversity Routing</span>
                    <span className="text-xs font-semibold text-emerald-600 font-mono">{results.latencies.diversity.toFixed(3)} ms</span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-slate-400">Echo Chamber Index:</span>
                        <span className="font-bold text-emerald-600">{(results.metrics.diversityAvgEchoIndex * 100).toFixed(1)}%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                        <div 
                          className="bg-emerald-500 h-full transition-all duration-500" 
                          style={{ width: `${Math.min(100, results.metrics.diversityAvgEchoIndex * 100)}%` }} 
                        />
                      </div>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Shared Interests:</span>
                      <span className="font-bold text-slate-700">{results.metrics.diversityAvgSharedInterests} average</span>
                    </div>
                  </div>
                </div>

              </div>
            )}

            {/* FORMULA DETAILS EXPANDED VIEW */}
            <AnimatePresence>
              {showFormulaInfo && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="bg-slate-900 text-slate-100 rounded-2xl p-5 border border-slate-800 shadow-inner text-xs relative">
                    <button 
                      onClick={() => setShowFormulaInfo(false)}
                      className="absolute top-4 right-4 text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    
                    <h4 className="text-sm font-bold tracking-tight text-white mb-2 flex items-center gap-1.5">
                      <Cpu className="w-4 h-4 text-indigo-400" />
                      Social Compatibility Mathematics & Optimization Algorithm
                    </h4>
                    <p className="text-slate-300 mb-4 font-normal leading-relaxed">
                      Instead of relying purely on vector cosine mapping (which pushes users into extreme disciplinary clusters), our system incorporates <strong>multi-objective optimization coefficients</strong>:
                    </p>

                    <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 mb-4 flex flex-col justify-center items-center text-center">
                      <code className="text-xs md:text-sm text-indigo-300 font-semibold font-mono tracking-wide">
                        Compatibility Score = &alpha; &middot; Cos(Emb_a, Emb_b) + &beta; &middot; Jaccard(Cat_a, Cat_b) + &gamma; &middot; IDF_Specialty - &delta; &middot; Friction_Penalty + &epsilon; &middot; Temporal_Weight
                      </code>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                      <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/50">
                        <strong className="text-slate-100 block mb-1">Cosine Sim (&alpha;)</strong>
                        <span className="text-slate-400 block leading-relaxed">Measures raw deep semantic cognitive alignment from our 512-dimensional vector space.</span>
                      </div>
                      <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/50">
                        <strong className="text-slate-100 block mb-1">Domain Jaccard (&beta;)</strong>
                        <span className="text-slate-400 block leading-relaxed">Calculates overlapping primary tags e.g. STEM, Humanities to match cross-disciplinary alignment.</span>
                      </div>
                      <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/50">
                        <strong className="text-slate-100 block mb-1">Specialty IDF (&gamma;)</strong>
                        <span className="text-slate-400 block leading-relaxed">Awards higher weight to rare niche topics (IDF: log scale rarity metric), avoiding generic overlaps.</span>
                      </div>
                      <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/50 pb-4">
                        <strong className="text-rose-400 block mb-1">Friction (&delta;)</strong>
                        <span className="text-slate-400 block leading-relaxed">Penalizes combinations with known ideological friction (e.g., STEM + Arts direct collision threshold).</span>
                      </div>
                      <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/50">
                        <strong className="text-slate-100 block mb-1">Decay Recency (&epsilon;)</strong>
                        <span className="text-slate-400 block leading-relaxed">Decays weights exponentially based on profile dormancy, yielding high value to active relationships.</span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* TAB CARDS HEADER & VIEW SELECTOR */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs py-2 px-4 flex items-center justify-between flex-wrap gap-2">
              <div className="flex gap-1.5" id="view-layout-tabs">
                <button
                  onClick={() => setActiveTab("sideBySide")}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                    activeTab === "sideBySide" 
                      ? "bg-indigo-600 text-white" 
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  All Side-by-Side Comparison
                </button>
                <button
                  onClick={() => setActiveTab("standard")}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                    activeTab === "standard" 
                      ? "bg-slate-800 text-white" 
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  1. Standard Cosine
                </button>
                <button
                  onClick={() => setActiveTab("custom")}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                    activeTab === "custom" 
                      ? "bg-indigo-900 text-white" 
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  2. Hybrid Engine
                </button>
                <button
                  onClick={() => setActiveTab("diversity")}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                    activeTab === "diversity" 
                      ? "bg-emerald-700 text-white" 
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  3. Anti-Echo Chamber
                </button>
              </div>

              <div className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5 pr-2">
                <Info className="w-3.5 h-3.5 text-slate-300" />
                Click any profile to inspect model coefficients decomposition
              </div>
            </div>

            {/* RESULTS CONTENT DECKS */}
            {isComputing && !results ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center flex-1 flex flex-col items-center justify-center">
                <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mb-3" />
                <p className="text-sm text-slate-500 font-semibold">Executing multi-factor matching algorithms...</p>
              </div>
            ) : results ? (
              <div className="flex-1 min-h-0">
                <AnimatePresence mode="wait">
                  {/* SIDE-BY-SIDE ALL GRID VIEW */}
                  {activeTab === "sideBySide" && (
                    <motion.div
                      key="sideBySide"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="grid grid-cols-1 md:grid-cols-3 gap-6"
                    >
                      {/* 1. Cosine Column */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col shadow-xs">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 bg-slate-400 rounded-full" />
                            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide">1. Standard Cosine</h3>
                          </div>
                          <span className="text-[10px] font-bold text-slate-400">VECTORS ONLY</span>
                        </div>
                        <div className="space-y-3 overflow-y-auto max-h-[60vh] pr-1 divide-y divide-slate-100 divide-dashed">
                          {results.standardRecs.map((rec, idx) => (
                            <MatchCardSmall
                              key={`std-${rec.candidateId}`}
                              rec={rec}
                              rank={idx + 1}
                              isSelected={selectedCandidate?.candidateId === rec.candidateId}
                              onSelect={() => setSelectedCandidate(rec)}
                              isCosineBaseline={true}
                            />
                          ))}
                        </div>
                      </div>

                      {/* 2. Custom Hybrid Column */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col shadow-sm border-indigo-200/50">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 bg-indigo-600 rounded-full" />
                            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">2. Custom Hybrid</h3>
                          </div>
                          <span className="text-[10px] bg-indigo-50 text-indigo-700 font-bold px-1.5 py-0.5 rounded border border-indigo-100">BALANCED</span>
                        </div>
                        <div className="space-y-3 overflow-y-auto max-h-[60vh] pr-1 divide-y divide-slate-100 divide-dashed">
                          {results.customRecs.map((rec, idx) => (
                            <MatchCardSmall
                              key={`cust-${rec.candidateId}`}
                              rec={rec}
                              rank={idx + 1}
                              isSelected={selectedCandidate?.candidateId === rec.candidateId}
                              onSelect={() => setSelectedCandidate(rec)}
                            />
                          ))}
                        </div>
                      </div>

                      {/* 3. Anti-Echo Chamber Diversity */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col shadow-xs border-emerald-200/50">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse" />
                            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">3. Anti-Echo Chamber</h3>
                          </div>
                          <span className="text-[10px] bg-emerald-50 text-emerald-700 font-bold px-1.5 py-0.5 rounded border border-emerald-100">DIVERSE</span>
                        </div>
                        <div className="space-y-3 overflow-y-auto max-h-[60vh] pr-1 divide-y divide-slate-100 divide-dashed">
                          {results.diversityRecs.map((rec, idx) => (
                            <MatchCardSmall
                              key={`div-${rec.candidateId}`}
                              rec={rec}
                              rank={idx + 1}
                              isSelected={selectedCandidate?.candidateId === rec.candidateId}
                              onSelect={() => setSelectedCandidate(rec)}
                            />
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {/* STANDARD VIEW */}
                  {activeTab === "standard" && (
                    <motion.div
                      key="standard"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="grid grid-cols-1 md:grid-cols-2 gap-4"
                    >
                      {results.standardRecs.map((rec, idx) => (
                        <MatchCardFull
                          key={`std-full-${rec.candidateId}`}
                          rec={rec}
                          rank={idx + 1}
                          isSelected={selectedCandidate?.candidateId === rec.candidateId}
                          onSelect={() => setSelectedCandidate(rec)}
                          highlightText={getMatchHighlightSentence(rec)}
                          isCosineBaseline={true}
                        />
                      ))}
                    </motion.div>
                  )}

                  {/* CUSTOM VIEW */}
                  {activeTab === "custom" && (
                    <motion.div
                      key="custom"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="grid grid-cols-1 md:grid-cols-2 gap-4"
                    >
                      {results.customRecs.map((rec, idx) => (
                        <MatchCardFull
                          key={`cust-full-${rec.candidateId}`}
                          rec={rec}
                          rank={idx + 1}
                          isSelected={selectedCandidate?.candidateId === rec.candidateId}
                          onSelect={() => setSelectedCandidate(rec)}
                          highlightText={getMatchHighlightSentence(rec)}
                        />
                      ))}
                    </motion.div>
                  )}

                  {/* DIVERSITY VIEW */}
                  {activeTab === "diversity" && (
                    <motion.div
                      key="diversity"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="grid grid-cols-1 md:grid-cols-2 gap-4"
                    >
                      {results.diversityRecs.map((rec, idx) => (
                        <MatchCardFull
                          key={`div-full-${rec.candidateId}`}
                          rec={rec}
                          rank={idx + 1}
                          isSelected={selectedCandidate?.candidateId === rec.candidateId}
                          onSelect={() => setSelectedCandidate(rec)}
                          highlightText={getMatchHighlightSentence(rec)}
                        />
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center flex-1 flex flex-col items-center justify-center">
                <AlertTriangle className="w-8 h-8 text-indigo-600 mb-3" />
                <p className="text-sm font-semibold text-slate-800">No matching evaluations computed.</p>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">Ensure Express server is running on Port 3000 to serve live dynamic social network matches.</p>
              </div>
            )}

          </section>
        </main>
      )}

      {/* FLOATING ACTION BOTTOM DRAWER (MODEL DECOMPOSITION DETAILS) */}
      <AnimatePresence>
        {selectedCandidate && (
          <motion.div
            initial={{ opacity: 0, y: 100 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 100 }}
            className="fixed bottom-0 left-0 right-0 z-50 bg-slate-900 text-slate-100 border-t border-slate-800 shadow-2xl p-6 px-12 rounded-t-3xl max-h-[85vh] overflow-y-auto"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-indigo-950 text-indigo-400 border border-indigo-800/80 rounded-2xl text-xl font-bold flex items-center justify-center">
                  #{selectedCandidate.candidateId}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    Score Deconstruction & Optimization Formula Breakdowns
                    {selectedCandidate.isDiversityInjection && (
                      <span className="text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-bold">
                        Cross-Disciplinary Injection
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Evaluating compatibility matching targets for #{targetUserId} against profile candidate #{selectedCandidate.candidateId}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedCandidate(null)}
                className="bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white p-2 rounded-full transition-colors flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scientific Breakdown details */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 text-xs">
              
              {/* Left Details block (profile, categories, explanation list) (5/12 cols) */}
              <div className="lg:col-span-5 space-y-4">
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-3.5">
                  <div className="flex justify-between items-center text-slate-400 text-[10px] font-bold tracking-wider uppercase border-b border-slate-800 pb-2">
                    <span>Metadata Profile</span>
                    <Users className="w-3.5 h-3.5 text-indigo-400" />
                  </div>
                  
                  <div>
                    <span className="text-slate-500 text-[10px] font-bold block uppercase mb-1">Disciplinary Groupings</span>
                    <div className="flex flex-wrap gap-1">
                      {selectedCandidate.userProfile.categories.map((c) => (
                        <span key={c} className="bg-slate-900 border border-slate-800 text-slate-300 font-bold px-2 py-0.5 rounded text-[11px]">
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-slate-500 text-[10px] font-bold block uppercase mb-1">Niche Expert Areas</span>
                    <div className="flex flex-wrap gap-1 leading-normal">
                      {selectedCandidate.userProfile.interests.map((it) => {
                        const isShared = targetUser?.interests.includes(it);
                        return (
                          <span 
                            key={it} 
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              isShared 
                                ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold" 
                                : "bg-slate-800 text-slate-400"
                            }`}
                          >
                            {it.replace('_', ' ')}
                            {isShared && " \u2714"}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-800 flex justify-between text-slate-400 leading-none">
                    <span>Active Level Status:</span>
                    <strong className="text-slate-200">
                      Last update {selectedCandidate.latestActivityDays.toFixed(1)} Days Ago
                    </strong>
                  </div>
                </div>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80">
                  <div className="text-[10px] font-bold tracking-wider text-indigo-400 uppercase mb-2">HYBRID EVALUATION CONCLUSION</div>
                  <p className="text-slate-300 leading-relaxed font-medium">
                    {getMatchHighlightSentence(selectedCandidate)}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-2 leading-relaxed italic border-l-2 border-indigo-500/40 pl-2">
                    "This math formulation weights embedding-level vector clusters while ensuring rare specialty tags get awarded, and divergent conflict pairs remain separate."
                  </p>
                </div>
              </div>

              {/* Right scoring logic table and components graph (7/12 cols) */}
              <div className="lg:col-span-7 bg-slate-950 p-5 rounded-2xl border border-slate-800/80 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-center text-slate-400 text-[10px] font-bold tracking-wider uppercase border-b border-slate-800 pb-2 mb-4">
                    <span>COEFFICIENT BREAKDOWN CONSOLES</span>
                    <span>SCORE MATRIX</span>
                  </div>

                  {/* Components detailed equations list */}
                  <div className="space-y-4">
                    
                    {/* Cosine */}
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-300 font-medium mb-1">
                        <span>1. Deep Cosine Vector Space Alignment</span>
                        <span className="font-mono text-slate-400">
                          {selectedCandidate.scoreBreakdown.cosineSimilarity.toFixed(4)} &middot; &alpha; ({params.alpha.toFixed(2)}) = 
                          <strong className="text-indigo-400 ml-1">+{selectedCandidate.scoreBreakdown.weightedCosine.toFixed(3)}</strong>
                        </span>
                      </div>
                      <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                        <div 
                          className="bg-indigo-500 h-full" 
                          style={{ width: `${Math.max(0, selectedCandidate.scoreBreakdown.cosineSimilarity * 100)}%` }} 
                        />
                      </div>
                    </div>

                    {/* Category */}
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-300 font-medium mb-1">
                        <span>2. Disciplinary Overlap Jaccard</span>
                        <span className="font-mono text-slate-400">
                          {selectedCandidate.scoreBreakdown.categoryAlignment.toFixed(4)} &middot; &beta; ({params.beta.toFixed(2)}) = 
                          <strong className="text-indigo-300 ml-1">+{selectedCandidate.scoreBreakdown.weightedCategory.toFixed(3)}</strong>
                        </span>
                      </div>
                      <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                        <div 
                          className="bg-indigo-300 h-full" 
                          style={{ width: `${Math.max(0, selectedCandidate.scoreBreakdown.categoryAlignment * 100)}%` }} 
                        />
                      </div>
                    </div>

                    {/* Rarity */}
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-300 font-medium mb-1">
                        <span>3. Shared Rare Interests Boost (IDF)</span>
                        <span className="font-mono text-slate-400">
                          {selectedCandidate.scoreBreakdown.rarityBonus.toFixed(4)} &middot; &gamma; ({params.gamma.toFixed(2)}) = 
                          <strong className="text-indigo-400 ml-1">+{selectedCandidate.scoreBreakdown.weightedRarity.toFixed(3)}</strong>
                        </span>
                      </div>
                      <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                        {/* Scale rarity up to 4 for IDF bar limits */}
                        <div 
                          className="bg-indigo-400 h-full" 
                          style={{ width: `${Math.max(0, Math.min(100, (selectedCandidate.scoreBreakdown.rarityBonus / 4) * 100))}%` }} 
                        />
                      </div>
                    </div>

                    {/* Conflict */}
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-300 font-medium mb-1">
                        <span className="text-rose-400 font-bold">4. Polarization & Conflict Penalty</span>
                        <span className="font-mono text-rose-400">
                          -{selectedCandidate.scoreBreakdown.conflictPenalty.toFixed(4)} &middot; &delta; ({params.delta.toFixed(2)}) = 
                          <strong className="ml-1">-{selectedCandidate.scoreBreakdown.weightedConflict.toFixed(3)}</strong>
                        </span>
                      </div>
                      <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                        <div 
                          className="bg-rose-500 h-full" 
                          style={{ width: `${Math.max(0, selectedCandidate.scoreBreakdown.conflictPenalty * 100)}%` }} 
                        />
                      </div>
                    </div>

                    {/* Temporal */}
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-300 font-medium mb-1">
                        <span>5. Decay Recency Timeline Weight</span>
                        <span className="font-mono text-slate-400">
                          {selectedCandidate.scoreBreakdown.temporalWeight.toFixed(4)} &middot; &epsilon; ({params.epsilon.toFixed(2)}) = 
                          <strong className="text-indigo-400 ml-1">+{selectedCandidate.scoreBreakdown.weightedTemporal.toFixed(3)}</strong>
                        </span>
                      </div>
                      <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden">
                        <div 
                          className="bg-indigo-400 h-full" 
                          style={{ width: `${Math.max(0, selectedCandidate.scoreBreakdown.temporalWeight * 100)}%` }} 
                        />
                      </div>
                    </div>

                  </div>
                </div>

                {/* Final aggregated block */}
                <div className="border-t border-slate-800 pt-4 mt-6 flex justify-between items-center">
                  <div>
                    <h5 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Calculated Compatibility Aggregation</h5>
                    <div className="text-2xl font-black text-indigo-400 font-mono tracking-wider mt-1">
                      {selectedCandidate.score.toFixed(6)}
                    </div>
                  </div>
                  
                  {selectedCandidate.isDiversityInjection && (
                    <div className="text-right">
                      <h5 className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">Weighted Novelty Sorting Score</h5>
                      <div className="text-xl font-bold text-emerald-400 font-mono mt-1">
                        {selectedCandidate.sortingScore.toFixed(6)}
                      </div>
                    </div>
                  )}
                </div>
              </div>

            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="bg-white border-t border-slate-200 py-4 px-6 text-center text-[11px] text-slate-400 mt-auto">
        Designed deterministically. Seed population initialized via Mulberry32 algorithm. Port 3000 Ingress Routing Active.
      </footer>
    </div>
  );
}

/* SUBCOMPONENT: Small Card for Side-by-Side column views */
interface MatchCardSmallProps {
  key?: any;
  rec: MatchReportItem;
  rank: number;
  isSelected: boolean;
  onSelect: () => void;
  isCosineBaseline?: boolean;
}

function MatchCardSmall({ rec, rank, isSelected, onSelect, isCosineBaseline = false }: MatchCardSmallProps) {
  const scoreDisplay = isCosineBaseline ? rec.score.toFixed(4) : rec.score.toFixed(4);
  const activeColor = rec.isDiversityInjection 
    ? "border-emerald-500 bg-emerald-50/40 shadow-xs" 
    : isSelected 
    ? "border-indigo-600 bg-indigo-50/30 shadow-xs" 
    : "hover:border-slate-300 hover:bg-slate-50";

  return (
    <div 
      className={`p-3 transition-all cursor-pointer rounded-xl border flex flex-col gap-2 ${
        isSelected ? activeColor : "border-slate-100 hover:border-slate-200 hover:bg-slate-50"
      }`}
      onClick={onSelect}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold bg-slate-100 text-slate-600 w-5 h-5 rounded-md flex items-center justify-center">
            {rank}
          </span>
          <span className="font-bold text-slate-800 text-[12px]">Profile #{rec.candidateId}</span>
        </div>
        <span className={`font-mono text-xs font-semibold ${
          rec.isDiversityInjection 
            ? "text-emerald-600" 
            : isCosineBaseline 
            ? "text-slate-600" 
            : "text-indigo-600"
        }`}>
          {scoreDisplay}
        </span>
      </div>

      <div className="flex items-center gap-1 flex-wrap">
        {rec.userProfile.categories.slice(0, 2).map((c) => (
          <span key={c} className="text-[9px] font-bold bg-slate-100 border border-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
            {c}
          </span>
        ))}
        {rec.isDiversityInjection && (
          <span className="text-[9px] font-bold bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-100">
            Divergent Anomalies
          </span>
        )}
      </div>

      <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-100 border-dashed leading-none">
        <span className="flex items-center gap-0.5">
          <Bookmark className="w-3 h-3 text-indigo-400" />
          {rec.sharedInterestsCount} overlap
        </span>
        <span>Act. {rec.latestActivityDays.toFixed(0)}d ago</span>
      </div>
    </div>
  );
}

/* SUBCOMPONENT: Detailed Large Card for single models grid lists */
interface MatchCardFullProps {
  key?: any;
  rec: MatchReportItem;
  rank: number;
  isSelected: boolean;
  onSelect: () => void;
  highlightText: string;
  isCosineBaseline?: boolean;
}

function MatchCardFull({ rec, rank, isSelected, onSelect, highlightText, isCosineBaseline = false }: MatchCardFullProps) {
  const borderStyle = rec.isDiversityInjection 
    ? "border-emerald-200 hover:border-emerald-400/80 bg-white" 
    : isSelected 
    ? "border-indigo-600 bg-indigo-50/10" 
    : "border-slate-200 hover:border-slate-300 bg-white";

  return (
    <div 
      className={`p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-4 shadow-2xs ${borderStyle}`}
      onClick={onSelect}
    >
      <div>
        {/* Card Header row */}
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 bg-indigo-50 text-indigo-700 font-bold rounded-xl text-xs flex items-center justify-center border border-indigo-100/50">
              {rank}
            </span>
            <div>
              <span className="font-bold text-slate-800 text-sm">Synthetic profile #{rec.candidateId}</span>
              <span className="text-[10px] text-slate-400 font-medium block">
                Last connection login: {rec.latestActivityDays.toFixed(1)} days ago
              </span>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider leading-none">MATCH SCORE</div>
            <div className={`text-lg font-black font-mono tracking-tight ${
              rec.isDiversityInjection 
                ? "text-emerald-600" 
                : isCosineBaseline 
                ? "text-slate-600" : "text-indigo-600"
            }`}>
              {rec.score.toFixed(5)}
            </div>
          </div>
        </div>

        {/* Categories tags line list */}
        <div className="flex flex-wrap gap-1 mb-3">
          {rec.userProfile.categories.map((c) => (
            <span key={c} className="text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-0.5 rounded-md">
              {c}
            </span>
          ))}
          {rec.isDiversityInjection && (
            <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-100 px-2.5 py-0.5 rounded-full">
              Diversity Injection
            </span>
          )}
        </div>

        {/* Cognitive bullet text highlighting matching reasons */}
        <p className="text-xs text-slate-500 font-medium leading-relaxed mb-3">
          {highlightText}
        </p>

        {/* Shared interests bullet overlay taglist */}
        {rec.sharedInterestsCount > 0 && (
          <div className="bg-slate-50 border border-slate-100 p-2.5 rounded-xl">
            <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1 flex items-center gap-1 leading-none">
              <Compass className="w-3.5 h-3.5 text-indigo-500" />
              Shared specialized interests ({rec.sharedInterestsCount})
            </span>
            <div className="flex flex-wrap gap-1 mt-1 leading-none">
              {rec.sharedInterests.map((interest) => (
                <span 
                  key={interest} 
                  className="bg-white border border-slate-200 text-[10px] text-slate-600 font-semibold px-2 py-0.5 rounded-full"
                >
                  {interest.replace('_', ' ')}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] text-indigo-600 font-bold border-t border-slate-100 pt-3 mt-1.5 leading-none">
        <span>Inspect model coefficients breakdown</span>
        <ArrowRight className="w-3.5 h-3.5 text-indigo-500 group-hover:translate-x-1 transition-transform" />
      </div>
    </div>
  );
}
