export const metadata = {
  title: 'Agentic Daily - AI Podcast',
  description: 'Daily AI-generated podcast from your chosen news sources with deep dives.'
};

import './globals.css';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

