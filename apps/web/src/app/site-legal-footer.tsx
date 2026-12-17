import Link from 'next/link';

export function SiteLegalFooter() {
  return (
    <footer className="site-legal-footer">
      <span>YouTube videos play through the official embedded player.</span>
      <nav aria-label="Legal and provider information">
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">YouTube Terms</a>
        <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google Privacy</a>
      </nav>
    </footer>
  );
}
