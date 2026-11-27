'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';

export default function GuestOfferPage() {
  const params = useParams();
  const offerId = params?.id || 'offer-1';

  // Shipping form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [isClaimed, setIsClaimed] = useState(false);
  const [otpCode, setOtpCode] = useState('');

  const offer = {
    id: offerId,
    title: 'Samsung Curved Gaming Monitor 27" (Like New)',
    seekerName: 'Folake Adeleke',
    location: 'Victoria Island, Lagos',
    category: 'Gadgets',
    imageUrl: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=800&auto=format&fit=crop&q=80',
    deliveryFee: 3500,
    description: 'Upgraded my home office setup! Giving away this Samsung 27-inch curved monitor to any student or junior creator in Lagos. Only recipient delivery fee applies via Wishora Escrow.'
  };

  const handlePaystackDeliveryClaim = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !address.trim()) {
      alert('Please fill out all recipient shipping details.');
      return;
    }

    const generatedOtp = `WSH-${Math.floor(1000 + Math.random() * 9000)}`;
    setOtpCode(generatedOtp);
    setIsClaimed(true);
  };

  if (isClaimed) {
    return (
      <div className="bg-white rounded-2xl border border-emerald-200 p-8 text-center max-w-lg mx-auto shadow-sm">
        <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto text-emerald-600 text-3xl mb-4">
          ✓
        </div>
        <h2 className="text-2xl font-black text-slate-900">Delivery Escrow Locked! 📦</h2>
        <p className="text-slate-600 text-sm mt-2">
          Your delivery fee of ₦{offer.deliveryFee.toLocaleString()} is secured in Wishora Escrow. Dispatch courier has been routed to {offer.seekerName}.
        </p>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 my-6 text-center">
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Your Secret Delivery OTP</p>
          <p className="text-3xl font-black text-indigo-600 tracking-widest mt-1">{otpCode}</p>
          <p className="text-[11px] text-slate-500 mt-2">
            Give this OTP to the dispatch courier ONLY after you inspect and physically receive the item.
          </p>
        </div>

        <a 
          href="wishora://"
          className="inline-block bg-indigo-600 text-white font-bold px-6 py-3 rounded-xl text-sm hover:bg-indigo-700 transition"
        >
          Track in Wishora App
        </a>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
      {/* Left Item Details */}
      <div className="md:col-span-2 space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full bg-emerald-600 flex items-center justify-center text-white font-bold text-sm">
                {offer.seekerName.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">{offer.seekerName}</h3>
                <p className="text-xs text-slate-500">{offer.location} · {offer.category}</p>
              </div>
            </div>
            <span className="bg-emerald-50 text-emerald-700 font-bold px-3 py-1 rounded-full text-xs border border-emerald-200">
              🤝 Community Giveaway
            </span>
          </div>

          <div className="w-full h-64 rounded-xl overflow-hidden mb-4 bg-slate-100">
            <img src={offer.imageUrl} alt={offer.title} className="w-full h-full object-cover" />
          </div>

          <h1 className="text-2xl font-black text-slate-900 leading-tight">{offer.title}</h1>
          <p className="text-slate-600 text-sm mt-3 leading-relaxed">{offer.description}</p>

          <div className="mt-6 p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-sm">
            <span className="text-slate-600 font-medium">Physical Item Cost:</span>
            <span className="font-extrabold text-emerald-600 uppercase">FREE (Community Gift)</span>
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start space-x-3">
          <span className="text-xl">🚚</span>
          <div className="text-xs text-slate-600 leading-relaxed">
            <strong className="text-slate-900">How Delivery Escrow Works:</strong> Recipient covers flat courier dispatch. Funds enter escrow and are only credited to the logistics partner after physical receipt with your OTP.
          </div>
        </div>
      </div>

      {/* Right Claim Shipping Details Form */}
      <div>
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm sticky top-24">
          <h2 className="text-lg font-black text-slate-900">Claim This Item</h2>
          <p className="text-xs text-slate-500 mt-1 mb-4">Enter shipping address & cover courier delivery fee.</p>

          <form onSubmit={handlePaystackDeliveryClaim} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Recipient Name *</label>
              <input 
                type="text" 
                required
                placeholder="Full Name" 
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number (For Courier) *</label>
              <input 
                type="tel" 
                required
                placeholder="08012345678" 
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Delivery Address *</label>
              <textarea 
                required
                rows={2}
                placeholder="Street Address, City, State" 
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Landmark / Delivery Notes</label>
              <input 
                type="text" 
                placeholder="Closest bus stop, apartment number..." 
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div className="border-t border-slate-200 pt-3 flex justify-between items-center text-sm">
              <span className="font-bold text-slate-700">Courier Dispatch Fee:</span>
              <span className="font-black text-indigo-600 text-base">₦{offer.deliveryFee.toLocaleString()}</span>
            </div>

            <button 
              type="submit"
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-3.5 rounded-xl text-sm shadow-md transition"
            >
              Pay ₦{offer.deliveryFee.toLocaleString()} & Claim Item
            </button>
          </form>

          <p className="text-[11px] text-slate-400 text-center mt-3">
            🛡️ Funds held in Wishora Escrow until OTP delivery.
          </p>
        </div>
      </div>
    </div>
  );
}
