# GreenConnect — AI-Based Community Environmental Issue Detection & Smart Resolution Management System

GreenConnect is a full-stack civic-tech environmental governance platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **SQLite + Prisma ORM**, **Leaflet + OpenStreetMap**, **Recharts**, and **Google Gemini Vision** (with a built-in smart local heuristic fallback).

## Key Features
1. **AI Vision Triage & Eco-Impact Estimator**: Upload a hazard photo (or try a sample hazard) to trigger the animated AI Scanner Beam, generating category detection, severity score (`1–100`), urgency tier (`Critical`, `High`, `Moderate`, `Low`), CO₂e impact estimate, citizen safety precautions, and a municipal/community action plan. Works out-of-the-box with zero external keys via the local fallback analyzer, and upgrades automatically when `GEMINI_API_KEY` is configured in `.env`.
2. **Duplicate & Hotspot Cluster Radar (~250m)**: Automatically checks open issues within 250 meters using Haversine geospatial distance and offers 1-click **"Corroborate & Boost Priority"** to avoid duplicate clutter.
3. **Before & After AI Resolution Verification + Interactive Slider**: Full lifecycle (`Reported` → `AI Triaged` → `Assigned` → `In Progress` → `Resolved` → `Verified`) with an interactive draggable Before/After comparison slider, AI resolution confidence check, and community verification voting.
4. **Community Eco-Squads & Adopt-a-Spot Micro-Bounties**: Citizens can join cleanup squads, pledge volunteer hours, earn **GreenPoints**, and climb the Community Champions leaderboard.
5. **Civic SLA & Neighborhood Eco-Health Dashboard**: Live 12h Critical SLA countdowns, Recharts analytics, neighborhood Eco-Health index (`0–100`), and 3 switchable views (**Hotspot Map**, **Kanban Workflow Board**, and **Filterable Grid**).

## Quick Start
```bash
npm install
npx prisma generate
npx prisma db push
npx tsx prisma/seed.ts
npm run dev
```

Open `http://localhost:3000`.
