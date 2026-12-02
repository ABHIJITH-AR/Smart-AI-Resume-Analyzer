import React from 'react';
import {
  BarChart3,
  TrendingUp,
  Clock,
  Trash2,
  Download,
  FileText,
  Sparkles,
  Award,
  Zap,
  PlusCircle,
} from 'lucide-react';
import { HistoryItem } from '../types';
import { deleteHistoryItem, getHistory } from '../services/api';
import { generatePdfReport } from '../utils/pdfGenerator';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
} from 'recharts';

interface DashboardViewProps {
  onSelectHistoryItem: (item: HistoryItem) => void;
  onStartNewAnalysis: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onSelectHistoryItem,
  onStartNewAnalysis,
}) => {
  const [history, setHistory] = React.useState<HistoryItem[]>([]);

  React.useEffect(() => {
    setHistory(getHistory());
  }, []);

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = deleteHistoryItem(id);
    setHistory(updated);
  };

  const averageAtsScore =
    history.length > 0
      ? Math.round(history.reduce((acc, curr) => acc + curr.atsScore, 0) / history.length)
      : 78;

  const averageQualityScore =
    history.length > 0
      ? Math.round(history.reduce((acc, curr) => acc + curr.qualityScore, 0) / history.length)
      : 82;

  // Prepare chart data from history or fallback
  const chartData =
    history.length > 0
      ? history.slice().reverse().map((item) => ({
          name: item.fileName.length > 12 ? item.fileName.slice(0, 12) + '...' : item.fileName,
          ATS: item.atsScore,
          Quality: item.qualityScore,
        }))
      : [
          { name: 'Dev Resume v1', ATS: 65, Quality: 70 },
          { name: 'Dev Resume v2', ATS: 74, Quality: 80 },
          { name: 'Dev Resume v3', ATS: 88, Quality: 92 },
        ];

  const skillFrequencyData = [
    { skill: 'React / TypeScript', count: 95 },
    { skill: 'Node.js / Express', count: 88 },
    { skill: 'SQL / Databases', count: 80 },
    { skill: 'Cloud (AWS / GCP)', count: 72 },
    { skill: 'CI/CD Pipelines', count: 68 },
    { skill: 'Docker / Containers', count: 60 },
  ];

  return (
    <div className="w-full max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Top Banner Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-8 rounded-2xl bg-[#0d0d0d] border border-[#262626] text-white shadow-sm">
        <div>
          <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-[#3b82f6]/15 text-[#3b82f6] border border-[#3b82f6]/30">
            Candidate Analytics Portal
          </span>
          <h2 className="text-3xl font-extrabold text-[#ffffff] mt-2">Resume Intelligence Dashboard</h2>
          <p className="text-sm text-slate-400 mt-1">
            Track ATS score progression, skill coverage, and past evaluation reports.
          </p>
        </div>

        <button
          onClick={onStartNewAnalysis}
          className="flex items-center gap-2 px-8 py-4 rounded-xl font-bold text-sm bg-[#2563eb] hover:bg-[#1d4ed8] text-white shadow-lg shadow-[#2563eb]/25 transition-all active:scale-95 cursor-pointer"
        >
          <PlusCircle className="w-5 h-5" />
          <span>New Resume Analysis</span>
        </button>
      </div>

      {/* Analytics KPI Widgets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-6 rounded-2xl bg-[#0d0d0d] border border-[#262626] hover:border-[#3b82f6]/40 shadow-sm space-y-2 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Average ATS Score
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#3b82f6]/15 text-[#3b82f6] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#ffffff]">
            {averageAtsScore}<span className="text-sm font-normal text-slate-400">/100</span>
          </div>
          <div className="w-full bg-[#000000] h-2 rounded-full overflow-hidden border border-[#262626]">
            <div className="bg-[#3b82f6] h-full rounded-full" style={{ width: `${averageAtsScore}%` }} />
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-[#0d0d0d] border border-[#262626] hover:border-[#3b82f6]/40 shadow-sm space-y-2 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Average Quality Index
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#3b82f6]/15 text-[#3b82f6] flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#ffffff]">
            {averageQualityScore}<span className="text-sm font-normal text-slate-400">/100</span>
          </div>
          <div className="w-full bg-[#000000] h-2 rounded-full overflow-hidden border border-[#262626]">
            <div className="bg-[#3b82f6] h-full rounded-full" style={{ width: `${averageQualityScore}%` }} />
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-[#0d0d0d] border border-[#262626] hover:border-[#3b82f6]/40 shadow-sm space-y-2 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Total Analyses Run
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#3b82f6]/15 text-[#3b82f6] flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#ffffff]">
            {history.length}
          </div>
          <p className="text-xs text-slate-400">Saved in local session memory</p>
        </div>

        <div className="p-6 rounded-2xl bg-[#0d0d0d] border border-[#262626] hover:border-[#3b82f6]/40 shadow-sm space-y-2 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Top Match Level
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#3b82f6]/15 text-[#3b82f6] flex items-center justify-center">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-[#ffffff]">
            {history.length > 0 ? `${Math.max(...history.map((h) => h.atsScore))}%` : '88%'}
          </div>
          <p className="text-xs text-emerald-400 font-semibold">High Match Target Achieved</p>
        </div>
      </div>

      {/* Visual Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Score Trend Line Chart */}
        <div className="p-6 sm:p-8 rounded-2xl bg-[#0d0d0d] border border-[#262626] shadow-sm space-y-4">
          <h3 className="text-base font-extrabold text-[#ffffff] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#3b82f6]" />
            ATS Score Progression Trend
          </h3>
          <div className="h-64 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} stroke="#262626" />
                <XAxis dataKey="name" stroke="#888888" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#888888" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0d0d0d',
                    borderRadius: '12px',
                    color: '#ffffff',
                    border: '1px solid #262626',
                  }}
                />
                <Line type="monotone" dataKey="ATS" stroke="#3b82f6" strokeWidth={3} dot={{ r: 5, fill: '#3b82f6' }} />
                <Line type="monotone" dataKey="Quality" stroke="#94a3b8" strokeWidth={2} strokeDasharray="4 4" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Skill Keyword Density Bar Chart */}
        <div className="p-6 sm:p-8 rounded-2xl bg-[#0d0d0d] border border-[#262626] shadow-sm space-y-4">
          <h3 className="text-base font-extrabold text-[#ffffff] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#3b82f6]" />
            Key Skill Coverage Index
          </h3>
          <div className="h-64 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={skillFrequencyData} layout="vertical">
                <XAxis type="number" domain={[0, 100]} stroke="#888888" fontSize={11} />
                <YAxis dataKey="skill" type="category" width={110} stroke="#888888" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0d0d0d',
                    borderRadius: '12px',
                    color: '#ffffff',
                    border: '1px solid #262626',
                  }}
                />
                <Bar dataKey="count" fill="#3b82f6" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Resume Analysis History Logs Table */}
      <div className="p-6 sm:p-8 rounded-2xl bg-[#0d0d0d] border border-[#262626] shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-[#262626] pb-4">
          <h3 className="text-lg font-extrabold text-[#ffffff] flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#3b82f6]" />
            Saved Analysis History ({history.length})
          </h3>
        </div>

        {history.length === 0 ? (
          <div className="text-center py-12 space-y-3">
            <FileText className="w-12 h-12 text-slate-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-400">
              No previous analyses saved in this session.
            </p>
            <button
              onClick={onStartNewAnalysis}
              className="px-6 py-3 rounded-xl text-xs font-bold text-white bg-[#2563eb] hover:bg-[#1d4ed8] shadow-lg shadow-[#2563eb]/25 active:scale-95 transition-all cursor-pointer"
            >
              Analyze Your First Resume
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#262626] text-slate-400 uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-2">Resume File</th>
                  <th className="py-3 px-2">Role</th>
                  <th className="py-3 px-2">ATS Score</th>
                  <th className="py-3 px-2">Date</th>
                  <th className="py-3 px-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262626]">
                {history.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => onSelectHistoryItem(item)}
                    className="hover:bg-[#171717] cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-2 font-semibold text-[#f8fafc]">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#3b82f6] shrink-0" />
                        <span className="truncate max-w-[180px]">{item.fileName}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-2 text-slate-400">
                      {item.targetRole || 'Software Professional'}
                    </td>
                    <td className="py-3.5 px-2 font-bold">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs ${
                          item.atsScore >= 80
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                            : item.atsScore >= 60
                            ? 'bg-[#3b82f6]/15 text-[#3b82f6] border border-[#3b82f6]/30'
                            : 'bg-red-950 text-red-400 border border-red-800'
                        }`}
                      >
                        {item.atsScore}/100
                      </span>
                    </td>
                    <td className="py-3.5 px-2 text-slate-400 text-xs">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-2 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            generatePdfReport(item.analysis);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#3b82f6] hover:bg-[#000000] cursor-pointer"
                          title="Download PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => handleDelete(item.id, e)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-[#000000] cursor-pointer"
                          title="Delete report"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
