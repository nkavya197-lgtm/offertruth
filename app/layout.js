import './globals.css';

export const metadata = {
  title: 'OfferTruth — offer letter decoder for freshers',
  description: 'Your CTC is lying to you. Decode any offer into guaranteed cash, real monthly in-hand, CTC inflation and red-flag clauses.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <a className="logo" href="/">Offer<span>Truth</span></a>
          <nav>
            <a href="/#decode">Decode an offer</a>
            <a href="/#compare">Compare</a>
            <a href="/#history">History</a>
          </nav>
        </header>
        <main className="wrap">{children}</main>
        <footer className="site-footer">
          OfferTruth · Built by Nalla Kavya (B.Tech Computer Science – Cybersecurity, GITAM) ·
          Estimates only, not financial or tax advice. Your offers never leave your browser history
          unless you paste text for decoding.
        </footer>
      </body>
    </html>
  );
}
