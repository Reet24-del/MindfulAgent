import React, { useState, useEffect, useCallback } from 'react';

const API_BASE = 'http://localhost:3001';

/* ── Types ──────────────────────────────────────────────────── */

interface StatsData {
  avgMood: number | null;
  avgSleep: number | null;
  totalEntries: number | null;
  gratitudeCount: number | null;
}

interface MoodDataPoint {
  mood_score: number;
  stress_level: number;
  timestamp: string;
}

interface CopingStrategy {
  id?: number;
  technique_name: string;
  trigger_category: string;
  steps: string;
  duration?: string;
  difficulty?: string;
  [key: string]: any;
}

interface CorrelationData {
  goodSleepMood: number | null;
  poorSleepMood: number | null;
}

interface GratitudeJournalEntry {
  timestamp: string;
  what_happened: string;
  why_grateful: string;
}

/* ── SQL Fetch Helper ───────────────────────────────────────── */

async function runSQL(sql: string): Promise<Record<string, any>[]> {
  const res = await fetch(`${API_BASE}/api/sql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: sql }),
  });
  const json = await res.json();
  return json.data ?? json.results ?? json.rows ?? [];
}

/* ── Stat Card ──────────────────────────────────────────────── */

const StatCard: React.FC<{
  icon: string;
  colorClass: string;
  label: string;
  value: string;
}> = ({ icon, colorClass, label, value }) => (
  <div className="stat-card glass-card">
    <div className={`stat-icon ${colorClass}`}>{icon}</div>
    <div>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  </div>
);

/* ── SVG Mood Trend Chart ───────────────────────────────────── */

const MoodChart: React.FC<{ data: MoodDataPoint[] }> = ({ data }) => {
  if (data.length === 0) {
    return (
      <div className="chart-card glass-card">
        <h3>📈 Mood &amp; Stress Trends</h3>
        <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '14px' }}>
          No mood data yet. Log some check-ins to see your trends!
        </div>
      </div>
    );
  }

  const padding = { top: 20, right: 24, bottom: 36, left: 36 };
  const svgWidth = 800;
  const svgHeight = 220;
  const chartW = svgWidth - padding.left - padding.right;
  const chartH = svgHeight - padding.top - padding.bottom;

  const yMin = 1;
  const yMax = 10;

  const xScale = (i: number) => padding.left + (data.length === 1 ? chartW / 2 : (i / (data.length - 1)) * chartW);
  const yScale = (v: number) => padding.top + chartH - ((v - yMin) / (yMax - yMin)) * chartH;

  const buildPath = (accessor: (d: MoodDataPoint) => number): string =>
    data.map((d, i) => `${xScale(i).toFixed(1)},${yScale(accessor(d)).toFixed(1)}`).join(' ');

  const buildAreaPath = (accessor: (d: MoodDataPoint) => number): string => {
    if (data.length === 0) return '';
    const points = data.map((d, i) => `${xScale(i).toFixed(1)},${yScale(accessor(d)).toFixed(1)}`);
    const startX = xScale(0).toFixed(1);
    const endX = xScale(data.length - 1).toFixed(1);
    const baselineY = (padding.top + chartH).toFixed(1);
    return `M${startX},${baselineY} L${points.join(' L')} L${endX},${baselineY} Z`;
  };

  const moodPath = buildPath((d) => d.mood_score);
  const stressPath = buildPath((d) => d.stress_level);
  const moodAreaPath = buildAreaPath((d) => d.mood_score);
  const stressAreaPath = buildAreaPath((d) => d.stress_level);

  // Y-axis labels
  const yTicks = [1, 3, 5, 7, 10];

  // X-axis labels – show a subset of dates
  const labelCount = Math.min(data.length, 7);
  const step = Math.max(1, Math.floor(data.length / labelCount));
  const xLabels: { i: number; label: string }[] = [];
  for (let j = 0; j < data.length; j += step) {
    const d = new Date(data[j].timestamp);
    xLabels.push({ i: j, label: `${d.getMonth() + 1}/${d.getDate()}` });
  }

  return (
    <div className="chart-card glass-card">
      <h3>📈 Mood &amp; Stress Trends</h3>
      <svg className="chart-svg" viewBox={`0 0 ${svgWidth} ${svgHeight}`} preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="mood-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--violet-400)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--violet-400)" stopOpacity="0.00" />
          </linearGradient>
          <linearGradient id="stress-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--rose-400)" stopOpacity="0.12" />
            <stop offset="100%" stopColor="var(--rose-400)" stopOpacity="0.00" />
          </linearGradient>
        </defs>

        {/* Grid lines */}
        {yTicks.map((t) => (
          <g key={t}>
            <line
              x1={padding.left}
              y1={yScale(t)}
              x2={svgWidth - padding.right}
              y2={yScale(t)}
              stroke="rgba(139,92,246,0.08)"
              strokeDasharray="4 4"
            />
            <text x={padding.left - 8} y={yScale(t) + 4} textAnchor="end" fill="#6b6580" fontSize="11">
              {t}
            </text>
          </g>
        ))}

        {/* X-axis labels */}
        {xLabels.map(({ i, label }) => (
          <text key={i} x={xScale(i)} y={svgHeight - 6} textAnchor="middle" fill="#6b6580" fontSize="10">
            {label}
          </text>
        ))}

        {/* Area fills */}
        <path d={moodAreaPath} fill="url(#mood-grad)" stroke="none" />
        <path d={stressAreaPath} fill="url(#stress-grad)" stroke="none" />

        {/* Mood line */}
        <path d={moodPath} fill="none" stroke="var(--violet-400)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {data.map((d, i) => (
          <circle key={`m-${i}`} cx={xScale(i)} cy={yScale(d.mood_score)} r="4" fill="var(--violet-400)" stroke="var(--bg-primary)" strokeWidth="2" />
        ))}

        {/* Stress line */}
        <path d={stressPath} fill="none" stroke="var(--rose-400)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="6 3" />
        {data.map((d, i) => (
          <circle key={`s-${i}`} cx={xScale(i)} cy={yScale(d.stress_level)} r="4" fill="var(--rose-400)" stroke="var(--bg-primary)" strokeWidth="2" />
        ))}
      </svg>
      <div className="chart-legend">
        <span>
          <span className="chart-legend-dot" style={{ background: 'var(--violet-400)' }} />
          Mood Score
        </span>
        <span>
          <span className="chart-legend-dot" style={{ background: 'var(--rose-400)' }} />
          Stress Level
        </span>
      </div>
    </div>
  );
};

/* ── Coping Card ────────────────────────────────────────────── */

const CopingCard: React.FC<{ strategy: CopingStrategy }> = ({ strategy }) => {
  const [expanded, setExpanded] = useState(false);

  const chipColor = (() => {
    const cat = (strategy.trigger_category ?? '').toLowerCase();
    if (cat.includes('anxiety') || cat.includes('stress')) return 'chip-rose';
    if (cat.includes('sleep') || cat.includes('relax')) return 'chip-emerald';
    if (cat.includes('energy') || cat.includes('motivation')) return 'chip-amber';
    return 'chip-violet';
  })();

  return (
    <div className="coping-card glass-card" onClick={() => setExpanded((v) => !v)}>
      <div className="coping-card-title">{strategy.technique_name}</div>
      <div className="coping-card-trigger">
        <span className={`chip ${chipColor}`}>{strategy.trigger_category}</span>
      </div>
      <div className="coping-card-meta">
        {strategy.duration && <span>⏱ {strategy.duration}</span>}
        {strategy.difficulty && <span>• 📊 {strategy.difficulty}</span>}
        <span style={{ marginLeft: 'auto', fontSize: '11px', color: 'var(--text-muted)' }}>
          {expanded ? '▲ Collapse' : '▼ Expand'}
        </span>
      </div>
      {expanded && (
        <div className="coping-card-steps">
          {strategy.steps}
        </div>
      )}
    </div>
  );
};

/* ── Main Dashboard ─────────────────────────────────────────── */

interface WellnessDashboardProps {
  tourStep?: number;
}

const WellnessDashboard: React.FC<WellnessDashboardProps> = ({ tourStep: _tourStep = 0 }) => {
  const [stats, setStats] = useState<StatsData>({
    avgMood: null,
    avgSleep: null,
    totalEntries: null,
    gratitudeCount: null,
  });
  const [moodData, setMoodData] = useState<MoodDataPoint[]>([]);
  const [strategies, setStrategies] = useState<CopingStrategy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [correlation, setCorrelation] = useState<CorrelationData>({
    goodSleepMood: null,
    poorSleepMood: null,
  });
  const [gratitudeEntries, setGratitudeEntries] = useState<GratitudeJournalEntry[]>([]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        avgMoodRes,
        avgSleepRes,
        totalRes,
        gratRes,
        moodTrendRes,
        copingRes,
        goodSleepRes,
        poorSleepRes,
        gratEntriesRes
      ] = await Promise.all([
        runSQL("SELECT AVG(mood_score) as avg_mood FROM mood_logs"),
        runSQL("SELECT AVG(sleep_hours) as avg_sleep FROM mood_logs"),
        runSQL("SELECT COUNT(*) as total FROM mood_logs"),
        runSQL("SELECT COUNT(*) as total FROM gratitude_journal"),
        runSQL("SELECT mood_score, stress_level, timestamp FROM mood_logs ORDER BY timestamp ASC"),
        runSQL("SELECT * FROM coping_strategies"),
        runSQL("SELECT AVG(mood_score) as avg_mood FROM mood_logs WHERE sleep_hours >= 7"),
        runSQL("SELECT AVG(mood_score) as avg_mood FROM mood_logs WHERE sleep_hours < 7"),
        runSQL("SELECT timestamp, what_happened, why_grateful FROM gratitude_journal ORDER BY timestamp DESC LIMIT 3"),
      ]);

      setStats({
        avgMood: avgMoodRes[0]?.avg_mood ?? null,
        avgSleep: avgSleepRes[0]?.avg_sleep ?? null,
        totalEntries: totalRes[0]?.total ?? null,
        gratitudeCount: gratRes[0]?.total ?? null,
      });

      setMoodData(
        moodTrendRes.map((r) => ({
          mood_score: Number(r.mood_score) || 0,
          stress_level: Number(r.stress_level) || 0,
          timestamp: String(r.timestamp),
        }))
      );

      setStrategies(copingRes as CopingStrategy[]);

      setCorrelation({
        goodSleepMood: goodSleepRes[0]?.avg_mood ?? null,
        poorSleepMood: poorSleepRes[0]?.avg_mood ?? null,
      });

      setGratitudeEntries(gratEntriesRes as GratitudeJournalEntry[]);
    } catch (err) {
      setError('Failed to load dashboard data. Please make sure the backend is running on localhost:3001.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const formatNumber = (val: number | null, decimals = 1): string => {
    if (val == null) return '—';
    return Number(val).toFixed(decimals);
  };

  if (loading) {
    return (
      <div className="dashboard">
        <div className="dashboard-header">
          <h2>Wellness Insights</h2>
          <p>Loading your wellness data<span className="loading-dots"></span></p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dashboard">
        <div className="dashboard-header">
          <h2>Wellness Insights</h2>
          <p style={{ color: 'var(--rose-300)' }}>⚠️ {error}</p>
        </div>
        <button className="btn btn-primary" onClick={fetchAll} style={{ marginTop: '12px' }}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="dashboard">
      <div className="dashboard-header">
        <h2>Wellness Insights</h2>
        <p>Your personal wellness overview — all data stays local.</p>
      </div>

      {/* Stats Row */}
      <div className="dashboard-grid">
        <StatCard icon="😊" colorClass="violet" label="Average Mood" value={formatNumber(stats.avgMood)} />
        <StatCard icon="🌙" colorClass="emerald" label="Average Sleep" value={`${formatNumber(stats.avgSleep)}h`} />
        <StatCard icon="📝" colorClass="amber" label="Total Entries" value={stats.totalEntries != null ? String(stats.totalEntries) : '—'} />
        <StatCard icon="🙏" colorClass="rose" label="Gratitude Count" value={stats.gratitudeCount != null ? String(stats.gratitudeCount) : '—'} />
      </div>

      {/* Mood Trend Chart */}
      <MoodChart data={moodData} />

      {/* Correlation and Gratitude Grid */}
      <div className="dashboard-grid" style={{ marginTop: '20px' }}>
        {/* Sleep vs Mood Correlation Card */}
        <div className="glass-card correlation-card">
          <h3 style={{ fontSize: '15px', color: 'var(--text-primary)' }}>📊 Sleep &amp; Mood Analysis</h3>
          <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
            Comparing your average mood score based on daily sleep quality.
          </p>

          <div className="correlation-bar-container">
            <div className="correlation-bar-label">
              <span>Good Sleep (≥ 7 Hours)</span>
              <span>{formatNumber(correlation.goodSleepMood)}/10</span>
            </div>
            <div className="correlation-bar-track">
              <div
                className="correlation-bar-fill emerald"
                style={{ width: `${(correlation.goodSleepMood ?? 0) * 10}%` }}
              />
            </div>
          </div>

          <div className="correlation-bar-container">
            <div className="correlation-bar-label">
              <span>Restricted Sleep (&lt; 7 Hours)</span>
              <span>{formatNumber(correlation.poorSleepMood)}/10</span>
            </div>
            <div className="correlation-bar-track">
              <div
                className="correlation-bar-fill violet"
                style={{ width: `${(correlation.poorSleepMood ?? 0) * 10}%` }}
              />
            </div>
          </div>

          <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontStyle: 'italic', marginTop: '4px' }}>
            💡 Tip: {((correlation.goodSleepMood ?? 0) - (correlation.poorSleepMood ?? 0)) > 0
              ? `You score ${formatNumber((correlation.goodSleepMood ?? 0) - (correlation.poorSleepMood ?? 0))} points higher on mood when sleeping 7+ hours!`
              : "Keep tracking sleep and mood to reveal correlation patterns."}
          </p>
        </div>

        {/* Gratitude Reflections feed */}
        <div className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={{ fontSize: '15px', color: 'var(--text-primary)' }}>🙏 Recent Gratitude Reflections</h3>
          {gratitudeEntries.length === 0 ? (
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', padding: '20px 0', textAlign: 'center' }}>
              No gratitude entries yet. Record moments in the chat!
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {gratitudeEntries.map((g, i) => (
                <div
                  key={i}
                  style={{
                    padding: '12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'rgba(139, 92, 246, 0.04)',
                    border: '1px solid rgba(139, 92, 246, 0.1)',
                  }}
                >
                  <p style={{ fontSize: '13px', color: 'var(--text-primary)', fontWeight: 500 }}>
                    ✨ {g.what_happened}
                  </p>
                  {g.why_grateful && (
                    <p style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '4px', fontStyle: 'italic' }}>
                      &ldquo;{g.why_grateful}&rdquo;
                    </p>
                  )}
                  <span style={{ fontSize: '9px', color: 'var(--text-muted)', display: 'block', marginTop: '6px' }}>
                    {new Date(g.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Coping Strategies */}
      <div style={{ marginTop: '20px' }}>
        <h3 style={{ fontSize: '16px', marginBottom: '16px' }}>🧘 Coping Strategies Library</h3>
        {strategies.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>
            No coping strategies found in the database yet.
          </p>
        ) : (
          <div className="coping-grid">
            {strategies.map((s, i) => (
              <CopingCard key={s.id ?? i} strategy={s} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default WellnessDashboard;
