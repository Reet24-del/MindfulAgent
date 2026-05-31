import React, { useState, useEffect, useRef, useCallback } from 'react';

const API_BASE = 'http://localhost:3001';

interface ChatMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  sql?: string | null;
  data?: Record<string, any>[] | null;
  timestamp: Date;
}

interface MoodFormData {
  mood_score: number;
  stress_level: number;
  sleep_hours: number;
  energy_level: number;
  activities: string;
  notes: string;
}

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'agent',
  text: "Hello! 🌿 I'm your MindfulAgent — a private wellness companion that lives entirely on your machine. I can help you track moods, explore patterns in your wellbeing data, suggest coping exercises, and celebrate your gratitude moments. What would you like to explore today?",
  timestamp: new Date(),
};

const SUGGESTIONS = [
  '🌙 How has my sleep been lately?',
  '📊 Show my mood trends this week',
  '😰 Suggest a coping exercise for anxiety',
  '🙏 Show recent gratitude entries',
  '💡 What activities boost my mood?',
  '📝 Log a mood check-in',
];

const BREATHING_PHASES: { label: string; duration: number }[] = [
  { label: 'Breathe In', duration: 4000 },
  { label: 'Hold', duration: 4000 },
  { label: 'Breathe Out', duration: 4000 },
];

const AFFIRMATIONS = [
  "You are doing the best you can, and that is more than enough. 🌿",
  "Taking care of your mind is a form of courage. Be gentle with yourself today. ✨",
  "Your feelings are valid, and you don't have to figure it all out right now. 🤍",
  "Every small breath counts. You are stronger and more resilient than you know. 🌱",
  "It's okay to slow down. Peace begins with a single moment of presence. 🌊",
  "You deserve the same kindness and compassion you give to everyone else. 💕",
  "Growth isn't linear. Celebrate where you are right now, in this moment. 🌸"
];

const moodEmoji = (score: number): string => {
  if (score <= 2) return '😢';
  if (score <= 4) return '😟';
  if (score <= 6) return '😐';
  if (score <= 8) return '😊';
  return '🤩';
};

/* ── Sub-components ─────────────────────────────────────────── */

const BreathingWidget: React.FC<{ active: boolean; onToggle: () => void }> = ({ active, onToggle }) => {
  const [phaseIndex, setPhaseIndex] = useState(0);

  useEffect(() => {
    if (!active) return;
    setPhaseIndex(0);
    let idx = 0;
    const interval = setInterval(() => {
      idx = (idx + 1) % BREATHING_PHASES.length;
      setPhaseIndex(idx);
    }, BREATHING_PHASES[0].duration);
    return () => clearInterval(interval);
  }, [active]);

  if (!active) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 24px 8px' }}>
        <button className="btn btn-ghost btn-sm" onClick={onToggle} style={{ width: '100%', maxWidth: '360px', border: '1px dashed rgba(139, 92, 246, 0.3)' }}>
          🫧 Calm Breathing Guide (Click to start box breathing)
        </button>
      </div>
    );
  }

  return (
    <div className="breathing-guide-card">
      <h4 style={{ fontSize: '12px', fontWeight: 600, color: 'var(--violet-300)', marginBottom: '14px', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
        Box Breathing Session
      </h4>
      <div className="breathing-circle" onClick={onToggle}>
        <span className="breathing-label">{BREATHING_PHASES[phaseIndex].label}</span>
      </div>
      <p style={{ marginTop: '14px', fontSize: '11px', color: 'var(--text-muted)' }}>
        Match your breath to the expanding circle. Click stop when finished.
      </p>
      <button className="btn btn-ghost btn-sm mt-3" onClick={onToggle} style={{ fontSize: '12px' }}>
        Stop Exercise
      </button>
    </div>
  );
};

const SqlBlock: React.FC<{ sql: string }> = ({ sql }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="sql-block" style={{ marginTop: '10px' }}>
      <div className="sql-block-header" onClick={() => setOpen(!open)}>
        <span>🔍 Generated SQL</span>
        <span>{open ? '▲' : '▼'}</span>
      </div>
      {open && <div className="sql-block-body">{sql}</div>}
    </div>
  );
};

const DataTable: React.FC<{ data: Record<string, any>[] }> = ({ data }) => {
  if (!data || data.length === 0) return null;
  const columns = Object.keys(data[0]);

  return (
    <div className="data-table-wrap" style={{ marginTop: '10px' }}>
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col}>{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, i) => (
            <tr key={i}>
              {columns.map((col) => (
                <td key={col}>{row[col] != null ? String(row[col]) : '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const MessageBubble: React.FC<{ msg: ChatMessage }> = ({ msg }) => (
  <div className={`chat-message ${msg.role}`}>
    <div className="chat-sender">{msg.role === 'user' ? 'You' : '🧠 MindfulAgent'}</div>
    <div className="chat-bubble">{msg.text}</div>
    {msg.role === 'agent' && msg.sql && <SqlBlock sql={msg.sql} />}
    {msg.role === 'agent' && msg.data && msg.data.length > 0 && <DataTable data={msg.data} />}
  </div>
);

/* ── Mood Check-in Modal ────────────────────────────────────── */

const MoodModal: React.FC<{
  onClose: () => void;
  onSubmit: (data: MoodFormData) => void;
  submitting: boolean;
}> = ({ onClose, onSubmit, submitting }) => {
  const [form, setForm] = useState<MoodFormData>({
    mood_score: 5,
    stress_level: 5,
    sleep_hours: 7,
    energy_level: 5,
    activities: '',
    notes: '',
  });

  const update = <K extends keyof MoodFormData>(key: K, value: MoodFormData[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(form);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content glass-card" onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginBottom: '20px', fontSize: '18px' }}>
          📝 Mood Check-in
        </h3>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Mood Score */}
          <div>
            <label style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between' }}>
              <span>Mood Score</span>
              <span>{moodEmoji(form.mood_score)} {form.mood_score}/10</span>
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={form.mood_score}
              onChange={(e) => update('mood_score', Number(e.target.value))}
              style={{ width: '100%', marginTop: '6px', accentColor: 'var(--violet-400)' }}
            />
          </div>

          {/* Stress Level */}
          <div>
            <label style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between' }}>
              <span>Stress Level</span>
              <span>{form.stress_level}/10</span>
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={form.stress_level}
              onChange={(e) => update('stress_level', Number(e.target.value))}
              style={{ width: '100%', marginTop: '6px', accentColor: 'var(--rose-400)' }}
            />
          </div>

          {/* Sleep Hours */}
          <div>
            <label style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
              Sleep Hours
            </label>
            <input
              type="number"
              className="input-field"
              min={0}
              max={24}
              step={0.5}
              value={form.sleep_hours}
              onChange={(e) => update('sleep_hours', Number(e.target.value))}
            />
          </div>

          {/* Energy Level */}
          <div>
            <label style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between' }}>
              <span>Energy Level</span>
              <span>⚡ {form.energy_level}/10</span>
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={form.energy_level}
              onChange={(e) => update('energy_level', Number(e.target.value))}
              style={{ width: '100%', marginTop: '6px', accentColor: 'var(--amber-400)' }}
            />
          </div>

          {/* Activities */}
          <div>
            <label style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
              Activities (comma-separated)
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g. yoga, walking, reading"
              value={form.activities}
              onChange={(e) => update('activities', e.target.value)}
            />
          </div>

          {/* Notes */}
          <div>
            <label style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
              Notes
            </label>
            <textarea
              className="input-field"
              placeholder="How are you feeling today?"
              value={form.notes}
              onChange={(e) => update('notes', e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '4px' }}>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Logging…' : '✨ Log Check-in'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ChatWindowProps {
  tourStep?: number;
  setTourStep?: (step: number) => void;
}

/* ── Main Chat Window ───────────────────────────────────────── */

const ChatWindow: React.FC<ChatWindowProps> = ({ tourStep = 0, setTourStep: _setTourStep }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [breathingActive, setBreathingActive] = useState(false);
  const [showMoodModal, setShowMoodModal] = useState(false);
  const [moodSubmitting, setMoodSubmitting] = useState(false);
  const [affirmationIdx, setAffirmationIdx] = useState(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  // Set a random affirmation on mount
  useEffect(() => {
    setAffirmationIdx(Math.floor(Math.random() * AFFIRMATIONS.length));
  }, []);

  const nextAffirmation = () => {
    setAffirmationIdx((prev) => (prev + 1) % AFFIRMATIONS.length);
  };

  const addMessage = useCallback((msg: ChatMessage) => {
    setMessages((prev) => [...prev, msg]);
  }, []);

  // Tour simulations
  useEffect(() => {
    if (tourStep === 2) {
      setBreathingActive(true);
    } else {
      setBreathingActive(false);
    }

    if (tourStep === 3) {
      const queryText = "Suggest a coping exercise for anxiety";
      let currentText = "";
      let i = 0;
      setInput('');
      const interval = setInterval(() => {
        if (i < queryText.length) {
          currentText += queryText[i];
          setInput(currentText);
          i++;
        } else {
          clearInterval(interval);
          setTimeout(() => {
            handleSend(queryText);
          }, 800);
        }
      }, 50);
      return () => clearInterval(interval);
    }

    if (tourStep === 4) {
      const queryText = "Am I happier on days I sleep more?";
      let currentText = "";
      let i = 0;
      setInput('');
      const interval = setInterval(() => {
        if (i < queryText.length) {
          currentText += queryText[i];
          setInput(currentText);
          i++;
        } else {
          clearInterval(interval);
          setTimeout(() => {
            handleSend(queryText);
          }, 800);
        }
      }, 50);
      return () => clearInterval(interval);
    }
  }, [tourStep]);

  const handleSend = useCallback(
    async (text?: string) => {
      const messageText = (text ?? input).trim();
      if (!messageText || loading) return;

      // Handle mood check-in special case
      if (messageText === '📝 Log a mood check-in') {
        setShowMoodModal(true);
        setInput('');
        return;
      }

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: messageText,
        timestamp: new Date(),
      };
      addMessage(userMsg);
      setInput('');
      setLoading(true);

      try {
        const historyToSend = messages
          .filter((m) => m.id !== 'welcome' && m.id !== 'error')
          .map((m) => ({ role: m.role, text: m.text }));

        const res = await fetch(`${API_BASE}/api/query`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: messageText,
            history: historyToSend,
          }),
        });
        const data = await res.json();
        if (!res.ok || data.error) {
          addMessage({
            id: `error-${Date.now()}`,
            role: 'agent',
            text: `⚠️ Error: ${data.error || 'Failed to process query.'}${data.details ? `\n\nDetails: ${data.details}` : ''}`,
            timestamp: new Date(),
          });
          return;
        }
        const agentMsg: ChatMessage = {
          id: `agent-${Date.now()}`,
          role: 'agent',
          text: data.reply ?? data.response ?? data.message ?? 'I processed your request.',
          sql: data.sql ?? null,
          data: data.data ?? null,
          timestamp: new Date(),
        };
        addMessage(agentMsg);
      } catch {
        addMessage({
          id: `error-${Date.now()}`,
          role: 'agent',
          text: '⚠️ Sorry, I couldn\'t connect to the server. Please make sure the backend is running on localhost:3001.',
          timestamp: new Date(),
        });
      } finally {
        setLoading(false);
        inputRef.current?.focus();
      }
    },
    [input, loading, addMessage]
  );

  const handleMoodSubmit = useCallback(
    async (formData: MoodFormData) => {
      setMoodSubmitting(true);
      try {
        const res = await fetch(`${API_BASE}/api/log-mood`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        });
        const data = await res.json();
        setShowMoodModal(false);
        addMessage({
          id: `user-${Date.now()}`,
          role: 'user',
          text: `📝 Logged mood check-in — Mood: ${formData.mood_score}/10, Stress: ${formData.stress_level}/10, Sleep: ${formData.sleep_hours}h`,
          timestamp: new Date(),
        });
        addMessage({
          id: `agent-${Date.now()}`,
          role: 'agent',
          text: data.message ?? '✅ Your mood check-in has been logged successfully! Keep tracking — every entry helps reveal patterns in your wellbeing. 🌱',
          timestamp: new Date(),
        });
      } catch {
        addMessage({
          id: `error-${Date.now()}`,
          role: 'agent',
          text: '⚠️ Failed to log your mood check-in. Please try again.',
          timestamp: new Date(),
        });
      } finally {
        setMoodSubmitting(false);
      }
    },
    [addMessage]
  );

  const handleSuggestionClick = (suggestion: string) => {
    if (suggestion === '📝 Log a mood check-in') {
      setShowMoodModal(true);
    } else {
      setInput(suggestion);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        {/* Breathing Widget */}
        <BreathingWidget active={breathingActive} onToggle={() => setBreathingActive((v) => !v)} />

        {/* Affirmation Banner */}
        <div className="affirmation-banner">
          <span className="affirmation-text">💡 {AFFIRMATIONS[affirmationIdx]}</span>
          <button className="affirmation-btn" onClick={nextAffirmation} title="Next affirmation">
            🔄
          </button>
        </div>

        {/* Suggestion Chips */}
        <div className="suggestions-row" style={{ marginTop: '12px' }}>
          {SUGGESTIONS.map((s) => (
            <button key={s} className="suggestion-chip" onClick={() => handleSuggestionClick(s)}>
              {s}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="chat-container" ref={scrollRef}>
          {messages.map((msg) => (
            <MessageBubble key={msg.id} msg={msg} />
          ))}
          {loading && (
            <div className="chat-message agent">
              <div className="chat-sender">🧠 MindfulAgent</div>
              <div className="chat-bubble">
                <span className="loading-dots">Thinking</span>
              </div>
            </div>
          )}
        </div>

        {/* Input Bar */}
        <div className="chat-input-bar">
          <div className="chat-input-wrap">
            <input
              ref={inputRef}
              type="text"
              className="input-field"
              placeholder="Ask about your wellness..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
            />
            <button className="btn btn-primary" onClick={() => handleSend()} disabled={loading || !input.trim()}>
              {loading ? '…' : 'Send ➤'}
            </button>
          </div>
        </div>
      </div>

      {/* Mood Modal */}
      {showMoodModal && (
        <MoodModal
          onClose={() => setShowMoodModal(false)}
          onSubmit={handleMoodSubmit}
          submitting={moodSubmitting}
        />
      )}
    </>
  );
};

export default ChatWindow;
