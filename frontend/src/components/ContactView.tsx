import React, { useState } from 'react';
import { Mail, MessageSquare, Send, CheckCircle2, ShieldCheck, Clock, AlertCircle } from 'lucide-react';

export const ContactView: React.FC = () => {
  const [submitted, setSubmitted] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: 'Resume Analysis',
    message: '',
  });

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!formData.name || !formData.email || !formData.message) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.toLowerCase().trim())) {
      setErrorMsg('Please enter a valid email address (e.g. name@example.com)');
      return;
    }
    setSubmitted(true);
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8 space-y-8">
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider bg-[#0d0d0d] text-slate-300 border border-[#262626]">
          <Mail className="w-4 h-4 text-[#3b82f6]" />
          24/7 AI &amp; Platform Support
        </div>
        <h2 className="text-3xl font-extrabold text-[#ffffff]">
          Contact Career &amp; Platform Support
        </h2>
        <p className="text-sm text-slate-400">
          Have questions about your ATS evaluation report or platform subscription? Reach out anytime.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="p-6 rounded-2xl bg-[#0d0d0d] hover:bg-[#171717] border border-[#262626] hover:border-[#3b82f6]/40 shadow-sm space-y-3 transition-all">
          <div className="w-8 h-8 rounded-lg bg-[#3b82f6]/15 text-[#3b82f6] flex items-center justify-center">
            <Mail className="w-4 h-4" />
          </div>
          <h3 className="font-extrabold text-[#ffffff] text-base">Email Support</h3>
          <p className="text-xs text-slate-400">Direct Helpdesk Support</p>
          <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
            <Clock className="w-3 h-3" /> Average response: &lt; 2 hours
          </span>
        </div>

        <div className="p-6 rounded-2xl bg-[#0d0d0d] hover:bg-[#171717] border border-[#262626] hover:border-[#3b82f6]/40 shadow-sm space-y-3 transition-all">
          <div className="w-8 h-8 rounded-lg bg-[#3b82f6]/15 text-[#3b82f6] flex items-center justify-center">
            <MessageSquare className="w-4 h-4" />
          </div>
          <h3 className="font-extrabold text-[#ffffff] text-base">24/7 AI Career Coach</h3>
          <p className="text-xs text-slate-400">Available 24/7 inside your dashboard</p>
          <span className="text-[11px] text-[#3b82f6] font-semibold">
            Instant Guidance Always Online
          </span>
        </div>

        <div className="p-6 rounded-2xl bg-[#0d0d0d] hover:bg-[#171717] border border-[#262626] hover:border-[#3b82f6]/40 shadow-sm space-y-3 transition-all">
          <div className="w-8 h-8 rounded-lg bg-[#3b82f6]/15 text-[#3b82f6] flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <h3 className="font-extrabold text-[#ffffff] text-base">System Status</h3>
          <p className="text-xs text-slate-400">All Systems Operational</p>
          <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
            ● 99.9% Uptime
          </span>
        </div>
      </div>

      {/* Form */}
      <div className="p-6 sm:p-8 rounded-2xl bg-[#0d0d0d] border border-[#262626] shadow-sm">
        {submitted ? (
          <div className="text-center py-8 space-y-3">
            <div className="w-14 h-14 rounded-full bg-emerald-400/10 border border-emerald-400/30 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-2xl font-extrabold text-[#ffffff]">
              Message Received!
            </h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Thank you for reaching out, {formData.name}. Our career support team will review your inquiry and respond shortly.
            </p>
            <button
              onClick={() => setSubmitted(false)}
              className="px-8 py-4 rounded-xl font-bold text-sm text-white bg-[#2563eb] hover:bg-[#1d4ed8] shadow-lg shadow-[#2563eb]/25 active:scale-95 transition-all cursor-pointer"
            >
              Send Another Message
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Name"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#262626] bg-[#000000] text-sm text-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="name@example.com"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#262626] bg-[#000000] text-sm text-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/50"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-800 text-red-400 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Subject
              </label>
              <select
                value={formData.subject}
                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-[#262626] bg-[#000000] text-sm text-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/50"
              >
                <option value="Resume Analysis">Resume Analysis</option>
                <option value="ATS Score Inquiry">ATS Score Inquiry</option>
                <option value="Billing & Subscription">Billing &amp; Subscription</option>
                <option value="Feature Suggestion">Feature Suggestion</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Your Message
              </label>
              <textarea
                rows={5}
                required
                value={formData.message}
                onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                placeholder="How can we assist you with your resume optimization?"
                className="w-full p-4 rounded-xl border border-[#262626] bg-[#000000] text-sm text-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82f6]/50"
              />
            </div>

            <button
              type="submit"
              className="w-full px-8 py-4 rounded-xl text-sm font-bold text-white bg-[#2563eb] hover:bg-[#1d4ed8] shadow-lg shadow-[#2563eb]/25 active:scale-95 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Send Message</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
