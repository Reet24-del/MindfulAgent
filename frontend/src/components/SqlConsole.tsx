import React, { useState, useRef, useCallback } from 'react';

const API_BASE = 'http://localhost:3001';

interface QueryResult {
  columns: string[];
  data: Record<string, unknown>[];
}

interface QuickQuery {
  label: string;
  sql: string;
}

const QUICK_QUERIES: QuickQuery[] = [
  {
    label: 'All Mood Logs',
    sql: 'SELECT * FROM mood_logs ORDER BY timestamp DESC',
  },
  {
    label: 'High Stress Days',
    sql: 'SELECT timestamp, mood_score, stress_level, notes FROM mood_logs WHERE stress_level >= 7',
  },
  {
    label: 'Sleep Analysis',
    sql: 'SELECT AVG(sleep_hours) as avg_sleep, MIN(sleep_hours) as min_sleep, MAX(sleep_hours) as max_sleep FROM mood_logs',
  },
  {
    label: 'Coping Library',
    sql: 'SELECT * FROM coping_strategies ORDER BY trigger_category',
  },
  {
    label: 'Gratitude Feed',
    sql: 'SELECT * FROM gratitude_journal ORDER BY timestamp DESC',
  },
];

const SCHEMA_TABLES = ['mood_logs', 'coping_strategies', 'gratitude_journal'];

const PLACEHOLDER_SQL =
  'SELECT mood_score, stress_level, sleep_hours FROM local_agent_data.mood_logs WHERE mood_score >= 7 ORDER BY timestamp DESC LIMIT 10';

interface SqlConsoleProps {
  tourStep?: number;
}

const SqlConsole: React.FC<SqlConsoleProps> = ({ tourStep = 0 }) => {
  const [sql, setSql] = useState('');
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [execTime, setExecTime] = useState<number | null>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  // Auto-prefill query for Tour Step 6
  React.useEffect(() => {
    if (tourStep === 6) {
      setSql('SELECT timestamp, mood_score, stress_level, notes FROM mood_logs WHERE stress_level >= 7');
    }
  }, [tourStep]);

  const executeQuery = useCallback(
    async (queryOverride?: string) => {
      const query = queryOverride ?? sql;
      if (!query.trim()) return;

      setLoading(true);
      setError(null);
      setResult(null);
      setExecTime(null);

      const t0 = performance.now();

      try {
        const res = await fetch(`${API_BASE}/api/sql`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query }),
        });

        const elapsed = Math.round(performance.now() - t0);
        setExecTime(elapsed);

        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(
            body?.error ?? `Query failed with status ${res.status}`
          );
        }

        const data: QueryResult = await res.json();
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An unknown error occurred');
      } finally {
        setLoading(false);
      }
    },
    [sql]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      executeQuery();
    }
  };

  const handleClear = () => {
    setSql('');
    setResult(null);
    setError(null);
    setExecTime(null);
    editorRef.current?.focus();
  };

  const handleQuickQuery = (query: string) => {
    setSql(query);
    executeQuery(query);
  };

  const formatCellValue = (value: unknown): string => {
    if (value === null || value === undefined) return '—';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  };

  return (
    <div className="sql-console">
      {/* Header */}
      <div className="dashboard-header">
        <h2 className="text-gradient">SQL Console</h2>
        <p>Query your wellness data directly</p>
      </div>

      {/* Quick Query Buttons */}
      <div className="suggestions-row" style={{ padding: 0 }}>
        {QUICK_QUERIES.map((q) => (
          <button
            key={q.label}
            className="suggestion-chip"
            onClick={() => handleQuickQuery(q.sql)}
          >
            {q.label}
          </button>
        ))}
      </div>

      {/* Editor Area */}
      <div>
        <textarea
          ref={editorRef}
          className="sql-editor"
          style={{ width: '100%' }}
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={PLACEHOLDER_SQL}
          spellCheck={false}
        />

        {/* Schema Reference Chips */}
        <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Tables:</span>
          {SCHEMA_TABLES.map((table) => (
            <span key={table} className="chip chip-violet">
              {table}
            </span>
          ))}
        </div>
      </div>

      {/* Action Bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button
          className="btn btn-primary"
          onClick={() => executeQuery()}
          disabled={loading || !sql.trim()}
        >
          {loading ? (
            <>
              <span className="loading-dots">Executing</span>
            </>
          ) : (
            <>▶ Execute Query</>
          )}
        </button>

        <button className="btn btn-ghost" onClick={handleClear}>
          ✕ Clear
        </button>

        {execTime !== null && (
          <span className="chip chip-emerald" style={{ marginLeft: 'auto' }}>
            ⏱ {execTime}ms
          </span>
        )}

        {result && (
          <span className="chip chip-violet">
            {result.data.length} {result.data.length === 1 ? 'row' : 'rows'} returned
          </span>
        )}
      </div>

      {/* Error Display */}
      {error && (
        <div
          className="glass-card"
          style={{
            padding: 16,
            borderColor: 'rgba(244, 63, 94, 0.35)',
            display: 'flex',
            gap: 10,
            alignItems: 'flex-start',
          }}
        >
          <span style={{ fontSize: 18 }}>⚠</span>
          <div>
            <div
              style={{
                fontWeight: 600,
                fontSize: 14,
                color: 'var(--rose-300)',
                marginBottom: 4,
              }}
            >
              Query Error
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: "'JetBrains Mono', monospace" }}>
              {error}
            </div>
          </div>
        </div>
      )}

      {/* Results Table */}
      <div className="sql-results">
        {result && result.columns.length > 0 && result.data.length > 0 ? (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  {result.columns.map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.data.map((row, i) => (
                  <tr key={i}>
                    {result.columns.map((col) => (
                      <td key={col}>{formatCellValue(row[col])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : result && result.data.length === 0 ? (
          <div
            className="glass-card flex-center"
            style={{
              padding: 40,
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <span style={{ fontSize: 28, opacity: 0.5 }}>📭</span>
            <span style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
              Query returned no results
            </span>
          </div>
        ) : !error && !loading ? (
          <div
            className="glass-card flex-center"
            style={{
              padding: 48,
              flexDirection: 'column',
              gap: 10,
              opacity: 0.6,
            }}
          >
            <span style={{ fontSize: 32 }}>🧠</span>
            <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>
              Write a query or pick a quick query above to get started
            </span>
            <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
              Ctrl + Enter to execute
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default SqlConsole;
