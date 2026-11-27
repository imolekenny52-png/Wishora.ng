import React from 'react';

export default function HomePage() {
  return (
    <div className="text-center py-12 max-w-xl mx-auto space-y-6">
      <div className="w-16 h-16 rounded-2xl bg-indigo-600 flex items-center justify-center text-white font-black text-2xl mx-auto shadow-md">
        W
      </div>
      <h1 className="text-3xl font-black text-slate-900 tracking-tight">Wishora Nigeria</h1>
      <p className="text-slate-600 text-sm leading-relaxed">
        Universal gift registry and community escrow. Celebrate milestones, post verified wishes, or give away items to your community with zero fraud.
      </p>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
        <a 
          href="/wish/gw-1"
          className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-6 py-3.5 rounded-xl text-sm transition shadow-sm"
        >
          View Demo Wish & Checkout
        </a>
        <a 
          href="/offer/offer-1"
          className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-3.5 rounded-xl text-sm transition shadow-sm"
        >
          View Community Giveaway Offer
        </a>
      </div>
    </div>
  );
}
