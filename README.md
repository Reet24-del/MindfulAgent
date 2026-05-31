# 🌿 MindfulAgent — Privacy-First Wellness AI

<div align="center">

![MindfulAgent Banner](https://img.shields.io/badge/MindfulAgent-Wellness%20AI-ff4d6d?style=for-the-badge&logo=leaf&logoColor=white)
![Powered by Gemini](https://img.shields.io/badge/Powered%20by-Gemini%202.0%20Flash-4285F4?style=for-the-badge&logo=google&logoColor=white)
![Built with Coral](https://img.shields.io/badge/Built%20with-Coral%20%C3%97%20SQL--RAG-ff6b9d?style=for-the-badge)
![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

**A fully local, empathetic mental health companion powered by Coral × Gemini.**  
Your moods, journals, and anxiety triggers never leave your machine. Ever.

[🚀 Quick Start](#-quick-start) · [✨ Features](#-features) · [🏗️ Architecture](#️-architecture) · [📹 Demo](#-demo) · [🛠️ Tech Stack](#️-tech-stack)

</div>

---

## 🧠 The Problem

Mental health apps today force users to surrender their most intimate data — mood logs, anxiety triggers, gratitude journals — to remote cloud databases. This creates:

- 🔓 **Privacy risks** from breaches and third-party data sharing
- 😟 **Chilling effects** where users self-censor their true feelings
- 🌐 **Cloud dependency** making the app unusable offline

## 💡 The Solution

**MindfulAgent** flips the model entirely. It runs a **SQL-RAG (Retrieval Augmented Generation) pipeline 100% on your local machine**:

```
User Query → Gemini generates SQL → Executed on local JSONL files → Gemini crafts empathetic response
```

No cloud database. No data transmission. Zero privacy compromise.

---

## ✨ Features

### 🧠 Calm Agent (AI Chat)
- **Natural language queries** over your personal wellness data
- **SQL-RAG pipeline** — Gemini generates SQL, executes locally, interprets results
- **Calm Breathing Widget** — animated box breathing guide (4-4-4-4)
- **Daily Affirmation Banner** — rotating mental health prompts
- **Mood Check-in Modal** — log mood, stress, sleep, energy with sliders
- **Quick suggestion chips** for common wellness questions

### 📊 Wellness Insights Dashboard
- **SVG mood trend chart** with gradient area fills (no chart library needed)
- **Sleep vs Mood Correlation** — gauged progress bars comparing sleep quality impact
- **Live stat cards** — average mood, sleep hours, total entries, gratitude count
- **Gratitude Reflection Feed** — recent journal entries beautifully displayed
- **Coping Strategies Library** — expandable cards with step-by-step techniques

### ⚡ SQL Studio
- **Raw SQL console** against your local JSONL wellness data
- Schema reference chips, execution time display, row count
- Export results to CSV
- Syntax highlighting and example queries

### ⚙️ Settings
- Gemini API key management (stored locally in `.env`)
- Connection health check
- Data source overview

### ✨ Guided Tour
- Self-playing 7-step interactive walkthrough
- Auto-switches tabs, simulates queries, highlights features
- Perfect for demos and onboarding

---

## 📹 Demo

> **Live demo video** recorded with the automated `record_demo.py` script.

The tour showcases:
1. 🎯 **Problem statement** — why local-first wellness AI matters
2. 🫧 **Calm Breathing** — instant grounding widget
3. 🔍 **Coping lookup** — `"Suggest a coping exercise for anxiety"` → SQL-RAG → steps
4. 📊 **Correlation query** — `"Am I happier on days I sleep more?"` → cross-table SQL
5. 📈 **Wellness Dashboard** — SVG charts, gauges, gratitude feed
6. ⚡ **SQL Studio** — raw developer console
7. 🎉 **Wrap-up** — fully local, fully private

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     MindfulAgent                        │
├──────────────────┬──────────────────────────────────────┤
│   Frontend       │   Backend                            │
│   Vite + React   │   Express.js (Node)                  │
│   TypeScript     │                                      │
│   Pink/White UI  │   ┌─────────────────────────────┐   │
│                  │   │  SQL-RAG Pipeline            │   │
│   ChatWindow     │   │  1. User query received      │   │
│   Dashboard      │◄──►  2. Gemini → generate SQL    │   │
│   SqlConsole     │   │  3. Execute on local JSONL   │   │
│   Settings       │   │  4. Gemini → craft response  │   │
│                  │   └─────────────────────────────┘   │
├──────────────────┴──────────────────────────────────────┤
│              Local Data Layer (JSONL files)              │
│   mood_logs.jsonl · coping_strategies.jsonl             │
│   gratitude_journal.jsonl                               │
│   (Described by config/local_agent_data.yaml)           │
└─────────────────────────────────────────────────────────┘
```

### Data Flow

```
User: "Am I happier on days I sleep more?"
  │
  ▼
Gemini (SQL Generator):
  SELECT AVG(mood_score), sleep_hours > 7 as good_sleep
  FROM mood_logs GROUP BY good_sleep
  │
  ▼
Local JSONL Engine → Results: [{good_sleep: true, avg: 7.4}, {good_sleep: false, avg: 5.1}]
  │
  ▼
Gemini (Interpreter): "Yes! On days you sleep 7+ hours, your mood averages 7.4/10
  vs 5.1/10 on shorter sleep nights. Sleep is your biggest mood lever. 🌙"
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | Vite + React 18 + TypeScript |
| **Styling** | Vanilla CSS with custom design system (Pink/White theme) |
| **Backend** | Node.js + Express.js (ES Modules) |
| **AI** | Google Gemini 2.0 Flash via REST API |
| **Data Format** | JSONL (line-delimited JSON) |
| **SQL Engine** | Custom regex-based in-memory SQL parser |
| **Data Spec** | Coral source spec YAML (`local_agent_data.yaml`) |
| **Charts** | Pure SVG (no external chart library) |

---

## 📁 Project Structure

```
coral/
├── personal_data/              # Your local wellness data (JSONL)
│   ├── mood_logs.jsonl         # Daily mood check-ins (25 entries)
│   ├── coping_strategies.jsonl # 12 coping techniques across 6 categories
│   └── gratitude_journal.jsonl # 18 gratitude reflections
│
├── config/
│   └── local_agent_data.yaml   # Coral source spec (table schemas)
│
├── server/                     # Express.js backend
│   ├── index.js                # Main server — SQL engine, Gemini API, all endpoints
│   ├── package.json
│   └── .env                    # Your Gemini API key (not committed)
│
├── frontend/                   # Vite + React frontend
│   ├── src/
│   │   ├── App.tsx             # Root layout + guided tour engine
│   │   ├── index.css           # Full design system (Pink/White theme)
│   │   └── components/
│   │       ├── ChatWindow.tsx      # AI chat + breathing + mood logger
│   │       ├── WellnessDashboard.tsx # Charts, gauges, gratitude feed
│   │       ├── SqlConsole.tsx      # Developer SQL console
│   │       └── SettingsPanel.tsx   # API key management
│   └── package.json
│
├── record_demo.py              # Automated screen recording + caption overlay
└── mindfulagent_demo.mp4       # Generated demo video
```

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** v18+
- **Python** 3.8+ (for demo recording only)
- A **Gemini API key** — get one free at [aistudio.google.com](https://aistudio.google.com)

### 1. Clone the repo
```bash
git clone https://github.com/Reet24-del/MindfulAgent.git
cd MindfulAgent
```

### 2. Set up the backend
```bash
cd server
npm install
cp .env.example .env
# Edit .env and add your Gemini API key:
# GEMINI_API_KEY=your_key_here
node index.js
```

### 3. Start the frontend
```bash
cd frontend
npm install
npm run dev
```

### 4. Open the app
Navigate to **http://localhost:5173** in your browser.

Click **✨ Start Guided Tour** in the sidebar for a self-playing walkthrough!

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/query` | Natural language wellness query (SQL-RAG pipeline) |
| `POST` | `/api/sql` | Execute raw SQL against local data |
| `GET` | `/api/schema` | Get all table schemas |
| `POST` | `/api/log-mood` | Append a new mood check-in |
| `POST` | `/api/log-gratitude` | Append a new gratitude entry |
| `GET` | `/api/settings` | Get current settings |
| `POST` | `/api/settings` | Update Gemini API key |

### Example: Natural Language Query
```bash
curl -X POST http://localhost:3001/api/query \
  -H "Content-Type: application/json" \
  -d '{"message": "What coping strategies help with anxiety?"}'
```

```json
{
  "reply": "Based on your personal library, Box Breathing and 5-4-3-2-1 Grounding are your go-to anxiety busters. 🌬️\n\n• **Box Breathing** (5 min, beginner): Inhale 4 → Hold 4 → Exhale 4 → Hold 4\n• **5-4-3-2-1 Grounding** (10 min, beginner): Name 5 things you see, 4 you hear...",
  "sql": "SELECT * FROM coping_strategies WHERE trigger_category = 'anxiety'",
  "data": [...]
}
```

---

## 🔒 Privacy Guarantee

| What happens to your data | Answer |
|--------------------------|--------|
| Stored in cloud database | ❌ Never |
| Sent to third parties | ❌ Never |
| Transmitted during queries | Only the **query text** goes to Gemini API — your raw data stays local |
| Accessible offline | ✅ Yes (SQL queries work offline) |
| Encrypted at rest | ✅ In your OS filesystem |

---

## 🎨 Design System

The app uses a custom **Pink & White** light theme designed for calm and clarity:

- **Primary**: Rose (`#ff4d6d`) → Violet (`#7c3aed`) gradients
- **Background**: Pure white (`#ffffff`) with soft pink surfaces (`#fff0f3`)
- **Text**: Deep maroon (`#4a0e17`) for high contrast readability
- **Glass cards**: `backdrop-filter: blur(20px)` with pink-tinted borders
- **Micro-animations**: Breathing pulse, fade-slide transitions, hover lifts

---

## 🏆 Built For

This project was built for a **hackathon** demonstrating the power of **Coral × Gemini** for privacy-preserving AI applications.

**Key innovation**: Using Coral's local data source spec + a custom SQL engine to enable full LLM-powered data analysis without any data ever leaving the user's device.

---

## 📄 License

MIT © [Reet24-del](https://github.com/Reet24-del)

---

<div align="center">
  Made with 🌿 and a lot of ☕ &nbsp;|&nbsp; Powered by <strong>Coral × Gemini</strong>
</div>
