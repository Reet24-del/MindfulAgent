import React, { useState, useEffect, useCallback } from 'react';

const API_BASE = 'http://localhost:3001';

interface TableSchema {
  name: string;
  description: string;
  columns: { name: string; type: string }[];
}

interface HealthResult {
  status: 'ok' | 'error';
  message?: string;
}

const SettingsPanel: React.FC = () => {
  // API Configuration state
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'disconnected' | 'unknown'>('unknown');
  const [provider, setProvider] = useState<'Groq' | 'Gemini' | ''>('');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Schema state
  const [schema, setSchema] = useState<TableSchema[]>([]);
  const [schemaLoading, setSchemaLoading] = useState(true);

  // Health check state
  const [healthResult, setHealthResult] = useState<HealthResult | null>(null);
  const [healthChecking, setHealthChecking] = useState(false);

  // Fetch current settings on mount
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/settings`);
        if (res.ok) {
          const data = await res.json();
          if (data.geminiApiKey) {
            setApiKey(data.geminiApiKey);
            setConnectionStatus('connected');
            setProvider(data.provider || 'Gemini');
          } else {
            setConnectionStatus('disconnected');
          }
        } else {
          setConnectionStatus('disconnected');
        }
      } catch {
        setConnectionStatus('disconnected');
      }
    };

    fetchSettings();
  }, []);

  // Fetch schema on mount
  useEffect(() => {
    const fetchSchema = async () => {
      setSchemaLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/schema`);
        if (res.ok) {
          const data = await res.json();
          setSchema(Array.isArray(data) ? data : data.tables ?? []);
        }
      } catch {
        // Schema unavailable – not critical
      } finally {
        setSchemaLoading(false);
      }
    };

    fetchSchema();
  }, []);

  // Save API key
  const handleSave = useCallback(async () => {
    if (!apiKey.trim()) return;

    setSaving(true);
    setSaveSuccess(false);

    try {
      const res = await fetch(`${API_BASE}/api/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ geminiApiKey: apiKey }),
      });

      if (res.ok) {
        setConnectionStatus('connected');
        setProvider(apiKey.startsWith('gsk_') ? 'Groq' : 'Gemini');
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      } else {
        setConnectionStatus('disconnected');
      }
    } catch {
      setConnectionStatus('disconnected');
    } finally {
      setSaving(false);
    }
  }, [apiKey]);

  // Test connection
  const handleTestConnection = useCallback(async () => {
    setHealthChecking(true);
    setHealthResult(null);

    try {
      const res = await fetch(`${API_BASE}/api/health`);
      if (res.ok) {
        const data = await res.json();
        setHealthResult({ status: 'ok', message: data.message ?? 'All systems operational' });
      } else {
        setHealthResult({ status: 'error', message: `Server responded with status ${res.status}` });
      }
    } catch (err) {
      setHealthResult({
        status: 'error',
        message: err instanceof Error ? err.message : 'Could not reach the server',
      });
    } finally {
      setHealthChecking(false);
    }
  }, []);

  return (
    <div className="settings-page">
      <div className="dashboard-header">
        <h2 className="text-gradient">Settings</h2>
        <p>Configure your MindfulAgent experience</p>
      </div>

      {/* ─── API Configuration ──────────────────────────────── */}
      <div className="settings-section">
        <h3>🔑 API Configuration {provider && `(${provider})`}</h3>
        <p>Connect your Gemini or Groq API key to enable AI-powered wellness insights.</p>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Status:</span>
          {connectionStatus === 'connected' ? (
            <span className="status-badge connected">● Connected</span>
          ) : connectionStatus === 'disconnected' ? (
            <span className="status-badge disconnected">● Disconnected</span>
          ) : (
            <span className="chip chip-amber">● Checking…</span>
          )}
        </div>

        <div className="settings-row">
          <div style={{ position: 'relative', flex: 1 }}>
            <input
              className="input-field"
              type={showKey ? 'text' : 'password'}
              placeholder="Enter your Gemini or Groq API key"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <button
              onClick={() => setShowKey(!showKey)}
              style={{
                position: 'absolute',
                right: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                fontSize: 14,
                padding: 4,
              }}
              title={showKey ? 'Hide key' : 'Show key'}
            >
              {showKey ? '🙈' : '👁'}
            </button>
          </div>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving || !apiKey.trim()}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>

        {saveSuccess && (
          <div
            className="chip chip-emerald mt-3"
            style={{ animation: 'fadeSlideUp 0.3s ease-out' }}
          >
            ✓ API key saved successfully
          </div>
        )}
      </div>

      {/* ─── Quick Actions ──────────────────────────────────── */}
      <div className="settings-section">
        <h3>⚡ Quick Actions</h3>
        <p>Test your connection or find setup instructions.</p>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className="btn btn-emerald btn-sm"
            onClick={handleTestConnection}
            disabled={healthChecking}
          >
            {healthChecking ? (
              <span className="loading-dots">Testing</span>
            ) : (
              <>🩺 Test Connection</>
            )}
          </button>

          <a
            href="https://aistudio.google.com/app/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm"
            style={{ textDecoration: 'none' }}
          >
            🔗 Get Gemini Key
          </a>

          <a
            href="https://console.groq.com/keys"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm"
            style={{ textDecoration: 'none' }}
          >
            🔗 Get Groq Key
          </a>
        </div>

        {healthResult && (
          <div
            className={`glass-card mt-3`}
            style={{
              padding: 14,
              borderColor:
                healthResult.status === 'ok'
                  ? 'rgba(52, 211, 153, 0.35)'
                  : 'rgba(244, 63, 94, 0.35)',
              animation: 'fadeSlideUp 0.3s ease-out',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 16 }}>
                {healthResult.status === 'ok' ? '✅' : '❌'}
              </span>
              <span
                style={{
                  fontSize: 14,
                  fontWeight: 500,
                  color:
                    healthResult.status === 'ok'
                      ? 'var(--emerald-300)'
                      : 'var(--rose-300)',
                }}
              >
                {healthResult.status === 'ok' ? 'Connection Healthy' : 'Connection Failed'}
              </span>
            </div>
            {healthResult.message && (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>
                {healthResult.message}
              </p>
            )}
          </div>
        )}
      </div>

      {/* ─── Data Overview ──────────────────────────────────── */}
      <div className="settings-section" style={{ maxWidth: 'none' }}>
        <h3>📊 Data Overview</h3>
        <p>Your local wellness database schema.</p>

        {schemaLoading ? (
          <div className="glass-card flex-center" style={{ padding: 32 }}>
            <span className="loading-dots" style={{ color: 'var(--text-muted)', fontSize: 14 }}>
              Loading schema
            </span>
          </div>
        ) : schema.length > 0 ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: 16,
            }}
          >
            {schema.map((table) => (
              <div key={table.name} className="glass-card" style={{ padding: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span style={{ fontSize: 16 }}>🗂</span>
                  <h4 style={{ fontSize: 15, fontWeight: 600 }}>{table.name}</h4>
                </div>
                {table.description && (
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
                    {table.description}
                  </p>
                )}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {table.columns.map((col) => (
                    <span key={col.name} className="chip chip-violet">
                      {col.name}
                      <span
                        style={{
                          marginLeft: 6,
                          fontSize: 10,
                          opacity: 0.7,
                          textTransform: 'uppercase',
                        }}
                      >
                        {col.type}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div
            className="glass-card flex-center"
            style={{ padding: 32, flexDirection: 'column', gap: 6 }}
          >
            <span style={{ fontSize: 24, opacity: 0.5 }}>📋</span>
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              No schema information available
            </span>
          </div>
        )}
      </div>

      {/* ─── About ──────────────────────────────────────────── */}
      <div className="settings-section">
        <h3>🧠 About MindfulAgent</h3>
        <p>
          MindfulAgent is your personal AI-powered wellness companion. It helps
          you track moods, manage stress, practice gratitude, and build healthy
          coping strategies — all powered by empathetic AI insights.
        </p>

        <div
          className="glass-card"
          style={{
            padding: 16,
            borderColor: 'rgba(52, 211, 153, 0.2)',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 18 }}>🔒</span>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4, color: 'var(--emerald-300)' }}>
                Privacy First
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0 }}>
                All your wellness data stays on your machine. Only the specific
                query results are sent to the Gemini API for generating
                empathetic responses.
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-muted)' }}>
          <span>Version 1.0.0</span>
          <span>•</span>
          <span>Built with 💜 for your well-being</span>
        </div>
      </div>
    </div>
  );
};

export default SettingsPanel;
