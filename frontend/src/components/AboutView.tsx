import React, { useState } from 'react';
import { HelpCircle, ChevronDown, Cpu } from 'lucide-react';

export const AboutView: React.FC = () => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const faqs = [
    {
      q: 'How does the AI calculate my ATS score?',
      a: 'Our engine is trained on standard Applicant Tracking System (ATS) filtering rules used by Fortune 500 companies (Taleo, Greenhouse, Workday, Lever). It evaluates header formatting, keyword density relative to industry standards, contact detail placement, bullet point quantification, and section structure.',
    },
    {
      q: 'Will my resume information remain private and secure?',
      a: 'Yes. Resume contents are parsed server-side in real-time and processed purely for generating your report. We do not sell or share candidate data with third parties.',
    },
    {
      q: 'How does Job Description matching work?',
      a: 'When you paste a target job description, our AI extracts required skills, core competencies, and critical keywords, comparing them directly against your uploaded resume to calculate an exact keyword overlap percentage and missing skill list.',
    },
    {
      q: 'Can I download the analysis report as a PDF?',
      a: 'Yes! Every analysis comes with a downloadable executive PDF report containing your ATS scorecard, strengths, weaknesses, and rewritten action bullets.',
    },
    {
      q: 'Which file formats are supported?',
      a: 'We support PDF, DOCX, and plain TXT files up to 10MB.',
    },
  ];

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-8 space-y-12">
      {/* Hero Header */}
      <div className="text-center space-y-4 max-w-3xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider bg-[#0d0d0d] text-slate-300 border border-[#262626]">
          <Cpu className="w-4 h-4 text-[#3b82f6]" />
          The Science Behind Smart AI Resume Analyzer
        </div>
        <h2 className="text-3xl sm:text-4xl font-extrabold text-[#ffffff]">
          Beating the ATS Gatekeepers with <span className="text-[#3b82f6]">AI Precision</span>
        </h2>
        <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
          Over 75% of job applications are filtered out by automated ATS scanners before a human recruiter ever sees them. Smart AI Resume Analyzer bridges that gap with real-time feedback.
        </p>
      </div>

      {/* How It Works Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="p-6 rounded-2xl bg-[#0d0d0d] hover:bg-[#171717] border border-[#262626] hover:border-[#3b82f6]/40 shadow-sm space-y-3 transition-all">
          <div className="w-8 h-8 rounded-lg bg-[#3b82f6]/15 text-[#3b82f6] flex items-center justify-center font-extrabold text-sm">
            1
          </div>
          <h3 className="text-base font-extrabold text-[#ffffff]">
            Document Parsing &amp; Token Extraction
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Extracts raw text, bullet hierarchies, dates, contact details, and technical skill matrices cleanly.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-[#0d0d0d] hover:bg-[#171717] border border-[#262626] hover:border-[#3b82f6]/40 shadow-sm space-y-3 transition-all">
          <div className="w-8 h-8 rounded-lg bg-[#3b82f6]/15 text-[#3b82f6] flex items-center justify-center font-extrabold text-sm">
            2
          </div>
          <h3 className="text-base font-extrabold text-[#ffffff]">
            Advanced AI Evaluation
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Evaluates quantification, action verb strength, grammar consistency, and section completeness.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-[#0d0d0d] hover:bg-[#171717] border border-[#262626] hover:border-[#3b82f6]/40 shadow-sm space-y-3 transition-all">
          <div className="w-8 h-8 rounded-lg bg-[#3b82f6]/15 text-[#3b82f6] flex items-center justify-center font-extrabold text-sm">
            3
          </div>
          <h3 className="text-base font-extrabold text-[#ffffff]">
            Actionable Optimization Roadmap
          </h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Generates specific bullet point rewrites, missing skill recommendations, and job match alignment advice.
          </p>
        </div>
      </div>

      {/* FAQ Accordion */}
      <div className="p-6 sm:p-8 rounded-2xl bg-[#0d0d0d] border border-[#262626] shadow-sm space-y-6">
        <h3 className="text-xl font-extrabold text-[#ffffff] flex items-center gap-2">
          <HelpCircle className="w-5 h-5 text-[#3b82f6]" />
          Frequently Asked Questions
        </h3>

        <div className="divide-y divide-[#262626]">
          {faqs.map((faq, idx) => (
            <div key={idx} className="py-4">
              <button
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full flex items-center justify-between text-left font-bold text-sm sm:text-base text-[#f8fafc] hover:text-[#3b82f6] transition-colors cursor-pointer"
              >
                <span>{faq.q}</span>
                <ChevronDown className={`w-5 h-5 transition-transform shrink-0 ${openFaq === idx ? 'rotate-180 text-[#3b82f6]' : 'text-slate-400'}`} />
              </button>

              {openFaq === idx && (
                <p className="mt-2 text-xs sm:text-sm text-slate-400 leading-relaxed pl-1">
                  {faq.a}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
