import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "mono/json",
  description: "Diff, validate, and host JSON — local-first tools in your browser.",
};

const themeScript = `
(function(){
  try {
    var t = localStorage.getItem('mj-theme');
    if (t === 'light' || t === 'dark') {
      document.documentElement.classList.toggle('dark', t === 'dark');
      document.documentElement.dataset.theme = t;
    } else {
      var prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
      document.documentElement.classList.toggle('dark', !prefersLight);
      document.documentElement.dataset.theme = prefersLight ? 'light' : 'dark';
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
