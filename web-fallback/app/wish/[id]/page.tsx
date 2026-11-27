'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';

export default function GuestWishPage() {
  const params = useParams();
  const wishId = params?.id || 'gw-1';

  // State
  const [sponsorName, setSponsorName] = useState('');
  const [sponsorEmail, setSponsorEmail] = useState('');
  const [sponsorAmount, setSponsorAmount] = useState('10000');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isPaid, setIsPaid] = useState(false);

  // Mock wish data matching app seed
  const wish = {
    id: wishId,
    title: 'MacBook Air M2 for Tech Bootcamp',
    seekerName: 'Blessing Ezechukwu',
    location: 'Yaba, Lagos',
    category: 'Education',
    targetAmount: 950000,
    fundedAmount: 680000,
    description: 'Awarded a tuition scholarship for backend engineering at AltSchool! Need a laptop to code daily. All contributions are held in Paystack escrow and paid directly to verified electronics merchant.',
    merchantUrl: 'https://jumia.com.ng/macbook-air-m2'
  };

  const pct = Math.min(Math.round((wish.fundedAmount / wish.targetAmount) * 100), 100);

  const handlePaystackSponsor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sponsorEmail.trim() || !sponsorAmount.trim()) {
      alert('Please enter your email and sponsorship amount.');
      return;
    }

    // @ts-ignore
    if (typeof window !== 'undefined' && window.PaystackPop) {
      // @ts-ignore
      const handler = window.PaystackPop.setup({
        key: 'pk_test_wishora_demo_key', // Replace with production public key
        email: sponsorEmail,
        amount: Number(sponsorAmount) * 100,
        currency: 'NGN',
        metadata: {
          wish_id: wishId,
          sponsor_name: isAnonymous ? 'Anonymous Well-Wisher' : sponsorName || 'Friend',
          is_anonymous: isAnonymous
        },
        callback: function (response: any) {
          setIsPaid(true);
        },
        onClose: function () {
          alert('Transaction was closed without payment.');
        }
      });
      handler.openIframe();
    } else {
      // Fallback demo simulation
      setTimeout(() => {
        setIsPaid(true);
      }, 600);
    }
  };

  if (isPaid) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-lg mx-auto shadow-sm">
        <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto text-emerald-600 text-3xl mb-4">
          ✓
        </div>
        <h2 className="text-2xl font-black text-slate-900">Sponsorship Escrowed! 🎉</h2>
        <p className="text-slate-600 text-sm mt-2">
          Thank you {isAnonymous ? 'Well-Wisher' : sponsorName || 'Friend'}! Your ₦{Number(sponsorAmount).toLocaleString()} sponsorship for {wish.seekerName}'s wish is safely secured in Wishora Escrow.
        </p>
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mt-6 text-xs text-slate-500">
          🛡️ Wishora Non-Cash Policy: Funds are disbursed directly to verified electronics vendor upon goal completion.
        </div>
        <a 
          href="wishora://"
          className="mt-6 inline-block bg-indigo-600 text-white font-bold px-6 py-3 rounded-xl text-sm hover:bg-indigo-700 transition"
        >
          View in Wishora App
        </a>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
      {/* Left Wish Overview */}
      <div className="md:col-span-2 space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center space-x-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center text-white font-bold text-sm">
              {wish.seekerName.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">{wish.seekerName}</h3>
              <p className="text-xs text-slate-500">{wish.location} · {wish.category}</p>
            </div>
          </div>

          <h1 className="text-2xl font-black text-slate-900 leading-tight">{wish.title}</h1>
          <p className="text-slate-600 text-sm mt-3 leading-relaxed">{wish.description}</p>

          {/* Funding Progress Bar */}
          <div className="mt-6">
            <div className="flex justify-between text-xs font-bold mb-2">
              <span className="text-slate-900">₦{wish.fundedAmount.toLocaleString()} <span className="text-slate-400 font-normal">of ₦{wish.targetAmount.toLocaleString()}</span></span>
              <span className="text-emerald-600">{pct}% Funded</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
              <div 
                className="bg-emerald-500 h-full rounded-full transition-all duration-500" 
                style={{ width: `${pct}%` }} 
              />
            </div>
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start space-x-3">
          <span className="text-xl">🛡️</span>
          <div className="text-xs text-slate-600 leading-relaxed">
            <strong className="text-slate-900">Wishora Escrow Protection:</strong> To eliminate cash fraud, Wishora does not disburse raw cash to individuals. Funds are strictly settled directly with verified vendor portals upon goal achievement.
          </div>
        </div>
      </div>

      {/* Right Zero-Auth Guest Sponsorship Form */}
      <div>
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm sticky top-24">
          <h2 className="text-lg font-black text-slate-900">Sponsor as Guest</h2>
          <p className="text-xs text-slate-500 mt-1 mb-4">Zero registration needed. Fast Paystack checkout.</p>

          <form onSubmit={handlePaystackSponsor} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Your Name</label>
              <input 
                type="text" 
                placeholder="e.g. Tunde (Optional)" 
                value={sponsorName}
                onChange={(e) => setSponsorName(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Email (For Escrow Receipt) *</label>
              <input 
                type="email" 
                placeholder="name@example.com" 
                required
                value={sponsorEmail}
                onChange={(e) => setSponsorEmail(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Sponsorship Amount (₦) *</label>
              <input 
                type="number" 
                min="500"
                required
                value={sponsorAmount}
                onChange={(e) => setSponsorAmount(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div className="flex items-center space-x-2 pt-1">
              <input 
                type="checkbox" 
                id="anon"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="rounded text-indigo-600"
              />
              <label htmlFor="anon" className="text-xs text-slate-600 font-medium">Keep my name anonymous</label>
            </div>

            <button 
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold py-3.5 rounded-xl text-sm shadow-md transition"
            >
              Pay ₦{Number(sponsorAmount || 0).toLocaleString()} via Paystack
            </button>
          </form>

          <p className="text-[11px] text-slate-400 text-center mt-3">
            🔒 Bank-grade 256-bit SSL encrypted. Powered by Paystack.
          </p>
        </div>
      </div>
    </div>
  );
}
