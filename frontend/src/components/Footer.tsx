import React from 'react';
import { FileText } from 'lucide-react';

interface FooterProps {
  setActiveTab: (tab: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ setActiveTab }) => {
  return (
    <footer className="bg-[#000000] text-[#f8fafc] border-t border-[#262626] transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12 mb-12">
          {/* Brand Col */}
          <div className="md:col-span-1 space-y-4">
            <div
              onClick={() => setActiveTab('home')}
              className="flex items-center gap-2.5 cursor-pointer w-fit"
            >
              <div className="w-10 h-10 rounded-xl bg-[#3b82f6] p-0.5 shadow-md shadow-[#3b82f6]/20">
                <div className="w-full h-full bg-black rounded-[10px] flex items-center justify-center">
                  <FileText className="w-5 h-5 text-[#3b82f6]" />
                </div>
              </div>
              <div>
                <span className="text-lg font-extrabold text-[#3b82f6]">Smart AI</span>
                <span className="text-lg font-extrabold text-[#ffffff] ml-1">Resume Analyzer</span>
              </div>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">
              Empowering job seekers worldwide with instant AI resume evaluation, ATS compliance scoring, keyword optimization, and real-time skill gap detection.
            </p>
          </div>

          {/* Core Product Links */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4">
              Core Platform
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <button onClick={() => setActiveTab('analyzer')} className="hover:text-[#3b82f6] transition-colors cursor-pointer">
                  AI Resume Analyzer
                </button>
              </li>
              <li>
                <button onClick={() => setActiveTab('dashboard')} className="hover:text-[#3b82f6] transition-colors cursor-pointer">
                  Analytics Dashboard
                </button>
              </li>
              <li>
                <button onClick={() => setActiveTab('compare')} className="hover:text-[#3b82f6] transition-colors cursor-pointer">
                  Multi-Resume Comparison
                </button>
              </li>
              <li>
                <button onClick={() => setActiveTab('pricing')} className="hover:text-[#3b82f6] transition-colors cursor-pointer">
                  Pricing Plans
                </button>
              </li>
            </ul>
          </div>

          {/* Resources */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4">
              Resources &amp; Guide
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li>
                <button onClick={() => setActiveTab('about')} className="hover:text-[#3b82f6] transition-colors cursor-pointer">
                  How ATS Algorithms Work
                </button>
              </li>
              <li>
                <button onClick={() => setActiveTab('about')} className="hover:text-[#3b82f6] transition-colors cursor-pointer">
                  Action Verbs Library
                </button>
              </li>
              <li>
                <button onClick={() => setActiveTab('about')} className="hover:text-[#3b82f6] transition-colors cursor-pointer">
                  Resume Formatting Tips
                </button>
              </li>
              <li>
                <button onClick={() => setActiveTab('contact')} className="hover:text-[#3b82f6] transition-colors cursor-pointer">
                  24/7 AI Support
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-[#262626] flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-4">
          <p>© {new Date().getFullYear()} Smart AI Resume Analyzer. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <button onClick={() => setActiveTab('about')} className="hover:text-white transition-colors cursor-pointer">
              Privacy Policy
            </button>
            <button onClick={() => setActiveTab('contact')} className="hover:text-white transition-colors cursor-pointer">
              Terms of Service
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
