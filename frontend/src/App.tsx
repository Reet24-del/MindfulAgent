import { useState, useEffect } from 'react';
import ChatWindow from './components/ChatWindow';
import WellnessDashboard from './components/WellnessDashboard';
import SqlConsole from './components/SqlConsole';
import SettingsPanel from './components/SettingsPanel';

type Tab = 'chat' | 'dashboard' | 'sql' | 'settings';

const navItems: { id: Tab; icon: string; label: string }[] = [
  { id: 'chat', icon: '🧠', label: 'Calm Agent' },
  { id: 'dashboard', icon: '📊', label: 'Wellness Insights' },
  { id: 'sql', icon: '⚡', label: 'SQL Studio' },
  { id: 'settings', icon: '⚙️', label: 'Settings' },
];

interface TourStep {
  title: string;
  content: string;
}

const TOUR_STEPS: Record<number, TourStep> = {
  1: {
    title: "🎯 Problem Statement & Intro",
    content: "Problem: How to deliver highly-empathetic wellness insights while keeping sensitive personal logs (moods, journals, anxiety triggers) 100% private. Solution: MindfulAgent, a local SQL-RAG companion."
  },
  2: {
    title: "🫧 Calm Breathing Widget",
    content: "We've automatically activated the Calm Breathing widget. Match your breath to the expanding pink pulsing circle to ground your mind instantly."
  },
  3: {
    title: "🔍 Versatility 1: Coping Lookup",
    content: "Let's ask the agent: 'Suggest a coping exercise for anxiety'. The local SQL engine finds suitable matching strategies and lists steps."
  },
  4: {
    title: "📊 Versatility 2: Data Correlation RAG",
    content: "Now let's run an analytical correlation check: 'Am I happier on days I sleep more?'. The agent compiles and interprets local logs."
  },
  5: {
    title: "📈 Visual Insights Dashboard",
    content: "We've switched to Wellness Insights. Notice the gorgeous area gradients under the trend curves, sleep correlation bars, and gratitude cards."
  },
  6: {
    title: "⚡ SQL Developer Console",
    content: "Finally, the SQL Studio lets advanced users write raw SQL queries against their local logs. Perfect for custom database analysis! 🚀"
  },
  7: {
    title: "🎉 Tour Completed!",
    content: "You've toured all key features. MindfulAgent is secure, beautifully styled, and fully local. Ready to win the hackathon!"
  }
};

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('chat');
  const [tourStep, setTourStep] = useState<number>(0);

  // Auto-play tour if URL query param ?tour=true is set
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tour') === 'true') {
      setTourStep(1);
    }
  }, []);

  // Self-advancing tour step timer
  useEffect(() => {
    if (tourStep === 0) return;

    // Determine delay for each step
    let delay = 5000; // default 5s
    if (tourStep === 1) delay = 6000;  // Intro / Problem Statement
    if (tourStep === 2) delay = 6000;  // Breathing
    if (tourStep === 3) delay = 10000; // Coping query typing + response
    if (tourStep === 4) delay = 12000; // Correlation query typing + response
    if (tourStep === 5) delay = 10000; // Dashboard highlight
    if (tourStep === 6) delay = 6000;  // SQL Console
    if (tourStep === 7) delay = 4000;  // Finish

    const timer = setTimeout(() => {
      if (tourStep < 7) {
        setTourStep((prev) => prev + 1);
      } else {
        setTourStep(0);
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [tourStep]);

  // Switch tabs automatically based on tour steps
  useEffect(() => {
    if (tourStep === 2 || tourStep === 3 || tourStep === 4) {
      setActiveTab('chat');
    } else if (tourStep === 5) {
      setActiveTab('dashboard');
    } else if (tourStep === 6) {
      setActiveTab('sql');
    }
  }, [tourStep]);

  const renderContent = () => {
    switch (activeTab) {
      case 'chat':
        return <ChatWindow tourStep={tourStep} setTourStep={setTourStep} />;
      case 'dashboard':
        return <WellnessDashboard tourStep={tourStep} />;
      case 'sql':
        return <SqlConsole tourStep={tourStep} />;
      case 'settings':
        return <SettingsPanel />;
    }
  };

  const handleNextStep = () => {
    if (tourStep < 7) {
      setTourStep((prev) => prev + 1);
    } else {
      setTourStep(0); // finish
    }
  };

  const handlePrevStep = () => {
    if (tourStep > 1) {
      setTourStep((prev) => prev - 1);
    }
  };

  return (
    <div className="app-shell">
      {/* ── Sidebar ─────────────────────────── */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-brand-icon">🌿</div>
          <div className="sidebar-brand-text">
            <h1>MindfulAgent</h1>
            <p>Your Private Wellness Companion</p>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <div
              key={item.id}
              id={`nav-${item.id}`}
              className={`sidebar-nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setActiveTab(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </div>
          ))}
        </nav>

        {/* Start Tour Button */}
        <div style={{ padding: '0 12px 12px' }}>
          <button
            onClick={() => setTourStep(1)}
            className="btn btn-emerald btn-sm"
            style={{ width: '100%', gap: '6px', fontSize: '12.5px', background: 'linear-gradient(135deg, var(--rose-400), var(--violet-500))', borderColor: 'var(--violet-400)' }}
          >
            ✨ Start Guided Tour
          </button>
        </div>

        <div className="sidebar-footer">
          <div style={{ fontSize: '10px', opacity: 0.6 }}>
            🔒 All data stays on your machine
          </div>
          <div style={{ marginTop: '4px', opacity: 0.4 }}>
            Powered by Coral × Gemini
          </div>
        </div>
      </aside>

      {/* ── Main Content ───────────────────── */}
      <main className="main-content" style={{ position: 'relative' }}>
        {renderContent()}

        {/* Tour Wizard Card Overlay */}
        {tourStep > 0 && (
          <div
            className="glass-card"
            style={{
              position: 'absolute',
              bottom: '24px',
              right: '24px',
              width: '320px',
              padding: '18px',
              zIndex: 1000,
              boxShadow: '0 12px 40px rgba(255, 77, 109, 0.25)',
              borderColor: 'var(--violet-300)',
              background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.95), rgba(255, 240, 243, 0.95))',
              color: 'var(--text-primary)',
              animation: 'fadeSlideUp 0.3s ease-out',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', color: 'var(--violet-500)', letterSpacing: '0.05em' }}>
                Guided Tour ({tourStep}/7)
              </span>
              <button
                onClick={() => setTourStep(0)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '13px' }}
              >
                ✕
              </button>
            </div>
            <h4 style={{ fontSize: '14.5px', fontWeight: 700, marginBottom: '8px', color: '#4a0e17' }}>
              {TOUR_STEPS[tourStep].title}
            </h4>
            <p style={{ fontSize: '12.5px', color: '#854d56', lineHeight: 1.5, marginBottom: '14px' }}>
              {TOUR_STEPS[tourStep].content}
            </p>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              {tourStep > 1 && (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={handlePrevStep}
                  style={{ fontSize: '11px', padding: '5px 10px' }}
                >
                  ◀ Back
                </button>
              )}
              <button
                className="btn btn-primary btn-sm"
                onClick={handleNextStep}
                style={{ fontSize: '11px', padding: '5px 12px', background: 'linear-gradient(135deg, var(--rose-500), var(--violet-500))' }}
              >
                {tourStep === 7 ? 'Finish 🎉' : 'Next Step ▶'}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
