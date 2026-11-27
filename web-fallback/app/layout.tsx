import React from 'react';
import Script from 'next/script';

export const metadata = {
  title: 'Wishora — Universal Gift Registry & Escrow Community',
  description: 'View, reserve and sponsor verified milestone wishes and community offers directly on the web with Paystack Escrow.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tailwindcss/typography@0.5.10/dist/typography.min.css" />
        <script src="https://cdn.tailwindcss.com"></script>
      </head>
      <body className="bg-slate-50 text-slate-900 min-h-screen antialiased">
        <Script src="https://js.paystack.co/v1/inline.js" strategy="beforeInteractive" />
        <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
          <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-black text-sm">
                W
              </div>
              <span className="font-extrabold text-xl tracking-tight text-slate-900">Wishora</span>
              <span className="text-xs bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded-full border border-emerald-200">
                Escrow Protected
              </span>
            </div>
            <a 
              href="wishora://"
              className="text-xs font-bold text-indigo-600 bg-indigo-50 border border-indigo-200 px-3 py-1.5 rounded-full hover:bg-indigo-100 transition"
            >
              Open in Wishora App
            </a>
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 py-8">
          {children}
        </main>

        <footer className="border-t border-slate-200 bg-white py-8 mt-16 text-center text-xs text-slate-500">
          <p>© 2026 Wishora Nigeria. Non-Cash Verified Escrow Community. Powered by Paystack.</p>
        </footer>
      </body>
    </html>
  );
}
