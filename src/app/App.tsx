const features = [
  { title: 'Medication schedule', description: 'Organize clinician-directed medication routines.', icon: '＋' },
  { title: 'Dose tracking', description: 'Record taken, skipped, or uncertain doses.', icon: '✓' },
  { title: 'Health records', description: 'Keep personal health information in one place.', icon: '▤' },
  { title: 'Helpful insights', description: 'Understand patterns without replacing clinical advice.', icon: '⌁' },
];

export default function App() {
  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Wanger MedTrack home">
          <span className="brand-mark">W</span>
          <span>Wanger <strong>MedTrack</strong></span>
        </a>
        <span className="status">Early development</span>
      </header>

      <section className="hero">
        <div className="eyebrow">PERSONAL HEALTH MANAGEMENT</div>
        <h1>Your health information,<br /><span>more organized.</span></h1>
        <p className="intro">
          A calmer place to manage medication routines, keep health records,
          and prepare for conversations with your care team.
        </p>
        <div className="notice" role="note">
          <strong>Important</strong>
          <span>MedTrack is an organizational tool, not a source of medical advice. It never tells you how to change or make up a dose.</span>
        </div>
      </section>

      <section className="feature-grid" aria-label="Platform capabilities">
        {features.map((feature) => (
          <article className="feature-card" key={feature.title}>
            <span className="feature-icon" aria-hidden="true">{feature.icon}</span>
            <h2>{feature.title}</h2>
            <p>{feature.description}</p>
          </article>
        ))}
      </section>

      <footer>
        <span>Wanger MedTrack · {new Date().getFullYear()}</span>
        <span>Privacy-first by design</span>
      </footer>
    </main>
  );
}