# Semantic Social Matching & Anti-Echo Chamber Recommendation Engine

An interactive, full-stack visualization and analytical dashboard evaluating multi-objective hybrid matching algorithms against traditional vector-only semantic search. This platform solves the "filter bubble" problem inherent to modern personalized social graphs, implementing real-time hyperparameter tuning and dynamic mathematical scoring decompositions.

---

## 🚀 Key Architectural Features

- **Multi-Factor Hybrid Matcher**: Balances raw vector semantic alignment alongside categorical overlaps, real-time niche-interest rarity calculations, ideological friction penalties, and exponential interaction decay.
- **Anti-Echo Chamber & Diversity Injection**: Automatically substitutes lowest-performing cohort candidates with high-novelty, cross-disciplinary anomalies (zero domain overlap, high-niche compatibility).
- **Interactive Multi-objective Control Console**: Allows sub-millisecond hyperparameter calibration across five coefficients ($\alpha, \beta, \gamma, \delta, \epsilon$).
- **Deterministic Synthetic Generator**: Embeds a synthetic population of 1,000+ profiles utilizing Mulberry32 RNG, sea-level Gaussian distributions for 512-dimensional embedding generation, and exponential activity logs.
- **Explainable AI (XAI) Coefficients Decomposition**: Visually breaks down the precise mathematical contribution of each sub-metric for any individual match.

---

## 📊 The Balancing Mathematics

Traditional social recommenders rely purely on cosine vector similarity, resulting in high disciplinary polarization (e.g., locking a STEM researcher in an exclusive STEM-only feedback loop). This system optimizes social graphs by evaluating compatibility via an interactive, multi-objective formula:

$$\text{Score} = \alpha \cdot \text{CosineSim}(E_a, E_b) + \beta \cdot \text{Jaccard}(C_a, C_b) + \gamma \cdot \text{IDF-Specialty} - \delta \cdot \text{Polarization-Penalty} + \epsilon \cdot e^{-\frac{t}{\tau}}$$

Where:
1. **$\text{CosineSim}$ ($\alpha$)**: Deep cognitive alignment mapped from a 512-dimensional vector embedding space.
2. **$\text{Jaccard}$ ($\beta$)**: Category & demographic alignment Jaccard similarity.
3. **$\text{IDF-Specialty}$ ($\gamma$)**: Focuses on rare mutual interest nodes rather than generic overlaps, weighted using Inverse Document Frequency (log-scale population-wide popularity metric).
4. **$\text{Polarization-Penalty}$ ($\delta$)**: Applies dynamic friction penalties for known ideological/domain-exclusives.
5. **$\text{Temporal Weight}$ ($\epsilon$)**: Accounts for profile active engagement levels using exponential decay (45-day half-life).

---

## 🛠️ Stack & Technologies

- **Frontend**: React 19, Tailwind CSS v4, Lucide Icons, Motion (Framer Motion)
- **Backend**: Express (Node.js/ESM), TypeScript 5.8, Esbuild, TSX, Performance APIs
- **Core Algorithms**: Multi-Factor Array Math, Mulberry32 Deterministic RNG, Inverse Document Frequency (IDF) Text Mining metrics

---

## 📦 Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Run the Development Server
```bash
npm run dev
```

### 3. Build for Production
```bash
npm run build
```
The compilation script builds the React client-side bundle under `/dist` and compiles the Node/TypeScript backend into a unified CJS server `dist/server.cjs` via Esbuild.

### 4. Start Production Server
```bash
npm start
```
