import Link from "next/link";

export default function HomePage() {
  return (
    <main className="site-shell">
      <header className="site-header">
        <Link className="brand" href="/" aria-label="Svaram home">
          <span className="brand-mark" aria-hidden="true">s</span>
          <span>Svaram</span>
        </Link>
        <nav className="header-actions" aria-label="Account">
          <Link className="text-link" href="/auth/sign-in">Sign in</Link>
          <Link className="button button-small" href="/auth/sign-up">Get started</Link>
        </nav>
      </header>

      <section className="hero">
        <p className="eyebrow"><span className="eyebrow-dot" /> Voice typing, made simple</p>
        <h1>Your voice.<br /><span>Everywhere you type.</span></h1>
        <p className="hero-copy">
          Speak naturally and turn your words into text. Svaram is building a
          faster, more accessible way to write across your browser.
        </p>
        <div className="hero-actions">
          <Link className="button" href="/auth/sign-up">Create your account <span aria-hidden="true">→</span></Link>
          <Link className="text-link" href="/auth/sign-in">I already have an account</Link>
        </div>
        <div className="hero-preview" aria-label="Svaram voice typing preview">
          <div className="preview-topline">
            <span className="preview-dot" />
            <span>Ready when you are</span>
            <span className="preview-shortcut">ALT + SPACE</span>
          </div>
          <div className="preview-content">
            <span className="preview-mic" aria-hidden="true">●</span>
            <div>
              <strong>Speak your mind.</strong>
              <p>Your words, written as you say them.</p>
            </div>
            <span className="preview-wave" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></span>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <span>Thoughtful voice typing for the modern web.</span>
        <span>© {new Date().getFullYear()} Svaram</span>
      </footer>
    </main>
  );
}
