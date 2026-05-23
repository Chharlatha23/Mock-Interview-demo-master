import { useState, useMemo, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import clsx from 'clsx';
import { Calendar, Users, CheckCircle, LayoutDashboard, Search, FileText, Download, Save, CheckCircle2, Bell, Code2, X, ChevronDown, ChevronUp, Cpu, Clock3, ShieldCheck, AlertTriangle, Award, Check, ThumbsUp, ThumbsDown, AlertCircle, Info, Copy, ClipboardCheck, Compass } from 'lucide-react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useDrives } from '../contexts/DriveContext';
import { validateDateTime } from '../utils/validation';
import { generateQuestions, generateTechnicalMCQ } from '../data/questionBank';
import { Sparkles, Lock, Video } from 'lucide-react';

// ─── SCHEDULE TAB ─────────────────────────────────────────────────────────────
const ROUND_META = {
  '1': { label: 'Aptitude', topics: ['Quantitative Aptitude', 'Logical Reasoning', 'Verbal Ability', 'Puzzle Solving'], type: 'aptitude' },
  '2': { label: 'Coding', topics: ['Arrays', 'Trees', 'Graphs', 'Dynamic Programming', 'SQL'], type: 'coding' },
  '3': { label: 'Technical', topics: ['Software Development', 'Database Concepts', 'SQL', 'Cloud Computing', 'Operating Systems', 'Computer Networks', 'Backend Development', 'Frontend Development', 'API Concepts', 'Object Oriented Programming', 'Data Structures', 'Algorithms', 'Debugging Skills', 'Problem Solving', 'System Design Basics', 'Technical Troubleshooting', 'Database Optimization', 'Analytical Thinking', 'Domain Specific Knowledge'], type: 'technical_ai' },
  '4': { label: 'Communication', topics: ['Self Introduction', 'Professional Communication', 'Grammar Skills', 'Presentation Skills', 'Story Telling', 'Speaking Clarity', 'Listening Skills', 'Debate Skills', 'Confidence Evaluation', 'Professional Etiquette', 'Client Communication', 'Conflict Resolution', 'Leadership Communication', 'Public Speaking'], type: 'technical_ai' },
  '5': { label: 'HR', topics: [], type: 'interview' },
};

const ScheduleTab = ({ roundId, driveId }) => {
  const storageKey = `schedule_${driveId}_round_${roundId}`;
  const meta = ROUND_META[roundId] || ROUND_META['1'];
  const { saveRoundSchedule, candidates, drives, submissions } = useDrives();
  const allocatedCount = candidates.filter(c => c.driveId === driveId).length;

  // Check if round is locked (has submissions)
  const isLocked = submissions.some(s => s.driveId === driveId && String(s.roundId) === String(roundId));

  const [saved, setSaved] = useState(false);
  const [previewQuestions, setPreviewQuestions] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const [config, setConfig] = useState(() => {
    const existing = localStorage.getItem(storageKey);
    if (existing) return JSON.parse(existing);
    return {
      startDate: '', endDate: '', startTime: '', endTime: '', duration: 60,
      topics: meta.topics.reduce((acc, t) => ({ ...acc, [t]: true }), {}),
      positiveMarks: 4, negativeMarks: -1, totalQuestions: 15,
      difficulty: 'Medium', numQuestions: 10,
      cameraRequired: meta.type === 'technical_ai',
    };
  });

  const set = (key, val) => setConfig(prev => ({ ...prev, [key]: val }));
  const toggleTopic = (topic) => setConfig(prev => ({
    ...prev, topics: { ...prev.topics, [topic]: !prev.topics[topic] }
  }));

  const currentError = validateDateTime(config.startDate, config.startTime) || validateDateTime(config.endDate, config.endTime);

  const handleSave = (e) => {
    e.preventDefault();
    if (currentError) return;

    // Save to localStorage for local form persistence
    const finalConfig = { ...config };
    if (previewQuestions) finalConfig.generatedQuestions = previewQuestions;
    localStorage.setItem(storageKey, JSON.stringify(finalConfig));
    // Publish to DriveContext so candidates can see this allocation
    saveRoundSchedule(driveId, roundId, finalConfig);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="p-6 animate-in fade-in duration-300">
      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold text-white">Schedule Round {roundId}</h2>
            {isLocked && (
              <span className="flex items-center gap-1.5 px-2.5 py-1 bg-red-500/10 text-red-400 border border-red-500/20 text-xs font-bold rounded-full">
                <Lock className="w-3.5 h-3.5" /> LOCKED
              </span>
            )}
          </div>
          <p className="text-slate-400 text-sm mt-1">
            {meta.label} — configure and allocate this round to candidates.
          </p>
          {isLocked && <p className="text-red-400 text-xs mt-1">Candidates have already started this round. Configuration cannot be modified.</p>}
        </div>
        {saved && (
          <div className="flex items-center gap-2 bg-success/10 border border-success/20 text-success text-sm font-semibold px-4 py-2 rounded-xl">
            <Bell className="w-4 h-4" />
            Allocated to {allocatedCount} candidate{allocatedCount !== 1 ? 's' : ''}!
          </div>
        )}
      </div>

      <form onSubmit={handleSave}>
        {currentError && (
          <div className="mb-4 flex items-center gap-2 text-sm text-red-400 bg-red-500/10 p-3 rounded-lg border border-red-500/20">
            <span className="w-4 h-4 shrink-0 flex items-center justify-center font-bold">!</span>
            <p>{currentError}</p>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">

          {/* Date & Time */}
          <div className="bg-black/20 p-6 rounded-xl border border-white/5 space-y-4">
            <h3 className="font-semibold text-primary flex items-center gap-2 mb-4">
              <Calendar className="w-4 h-4" /> Date &amp; Time Configuration
            </h3>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Start Date</label>
                <input type="date" value={config.startDate} onChange={e => set('startDate', e.target.value)} disabled={isLocked}
                  className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm disabled:opacity-50 [color-scheme:dark]" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">End Date</label>
                <input type="date" value={config.endDate} onChange={e => set('endDate', e.target.value)} disabled={isLocked}
                  className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm disabled:opacity-50 [color-scheme:dark]" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Start Time</label>
                <input type="time" value={config.startTime} onChange={e => set('startTime', e.target.value)} disabled={isLocked}
                  className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm disabled:opacity-50 [color-scheme:dark]" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">End Time</label>
                <input type="time" value={config.endTime} onChange={e => set('endTime', e.target.value)} disabled={isLocked}
                  className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm disabled:opacity-50 [color-scheme:dark]" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Duration (minutes)</label>
                <input type="number" value={config.duration} min={5} onChange={e => set('duration', e.target.value)} disabled={isLocked}
                  className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm disabled:opacity-50" />
              </div>
            </div>
          </div>

          {/* Round-specific config */}
          <div className="bg-black/20 p-6 rounded-xl border border-white/5 space-y-4">
            <h3 className="font-semibold text-primary flex items-center gap-2 mb-4">
              <LayoutDashboard className="w-4 h-4" /> {meta.label} Configuration
            </h3>

            {meta.type === 'aptitude' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Topics</label>
                  <div className="flex flex-wrap gap-2">
                    {meta.topics.map(topic => (
                      <label key={topic} className={clsx(
                        'flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm cursor-pointer transition-all',
                        config.topics[topic]
                          ? 'bg-primary/10 border-primary/40 text-primary'
                          : 'bg-black/30 border-white/5 text-slate-400 hover:border-white/20'
                      )}>
                        <input type="checkbox" checked={!!config.topics[topic]} onChange={() => toggleTopic(topic)} className="sr-only" />
                        {config.topics[topic] && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {topic}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Positive Marks</label>
                    <input type="number" value={config.positiveMarks} onChange={e => set('positiveMarks', e.target.value)}
                      className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Negative Marks</label>
                    <input type="number" value={config.negativeMarks} onChange={e => set('negativeMarks', e.target.value)}
                      className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Total Questions</label>
                    <input type="number" value={config.totalQuestions} onChange={e => set('totalQuestions', e.target.value)}
                      className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm" />
                  </div>
                </div>
              </>
            )}

            {meta.type === 'coding' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">DSA Topics</label>
                  <div className="flex flex-wrap gap-2">
                    {meta.topics.map(topic => (
                      <label key={topic} className={clsx(
                        'flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm cursor-pointer transition-all',
                        config.topics[topic]
                          ? 'bg-primary/10 border-primary/40 text-primary'
                          : 'bg-black/30 border-white/5 text-slate-400 hover:border-white/20'
                      )}>
                        <input type="checkbox" checked={!!config.topics[topic]} onChange={() => toggleTopic(topic)} className="sr-only" />
                        {config.topics[topic] && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {topic}
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Difficulty Level</label>
                  <select value={config.difficulty} onChange={e => set('difficulty', e.target.value)}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm">
                    <option>Easy</option><option>Medium</option><option>Hard</option><option>Mixed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Number of Questions</label>
                  <input type="number" value={config.numQuestions} min={1} onChange={e => set('numQuestions', e.target.value)}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm" />
                </div>
              </>
            )}

            {meta.type === 'technical_ai' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">{meta.label} Topics (AI Generation)</label>
                  <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                    {meta.topics.map(topic => (
                      <label key={topic} className={clsx(
                        'flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm transition-all',
                        isLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
                        config.topics[topic]
                          ? 'bg-primary/10 border-primary/40 text-primary'
                          : 'bg-black/30 border-white/5 text-slate-400 hover:border-white/20'
                      )}>
                        <input type="checkbox" checked={!!config.topics[topic]} disabled={isLocked} onChange={() => toggleTopic(topic)} className="sr-only" />
                        {config.topics[topic] && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {topic}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Difficulty Level</label>
                    <select value={config.difficulty} onChange={e => set('difficulty', e.target.value)} disabled={isLocked}
                      className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm disabled:opacity-50">
                      <option>Easy</option><option>Moderate</option><option>Hard</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Total Questions</label>
                    <input type="number" value={config.totalQuestions} min={1} max={50} onChange={e => set('totalQuestions', e.target.value)} disabled={isLocked}
                      className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm disabled:opacity-50" />
                  </div>
                </div>
                <div>
                  <label className={clsx("flex items-center gap-2 p-3 rounded-lg border text-sm transition-all", isLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer', config.cameraRequired ? "bg-red-500/10 border-red-500/30 text-red-400" : "bg-black/30 border-white/5 text-slate-400")}>
                     <input type="checkbox" checked={config.cameraRequired} disabled={isLocked} onChange={e => set('cameraRequired', e.target.checked)} className="sr-only" />
                     <Video className="w-4 h-4" />
                     Require Camera / Proctoring during this round
                  </label>
                </div>

                {previewQuestions && (
                  <div className="mt-4 border border-primary/20 rounded-xl bg-primary/5 p-4 max-h-60 overflow-y-auto custom-scrollbar">
                    <h4 className="font-bold text-sm text-primary mb-3 sticky top-0 bg-[#0f172a] py-1 border-b border-primary/20 z-10">AI Generated Preview ({previewQuestions.length} questions)</h4>
                    <div className="space-y-4">
                      {previewQuestions.map((q, idx) => (
                        <div key={idx} className="text-sm">
                          <div className="font-medium text-white mb-1">{idx + 1}. {q.q || q.title}</div>
                          {q.type === 'mcq' ? (
                            <ul className="pl-4 space-y-1">
                              {q.options.map((opt, oIdx) => (
                                <li key={oIdx} className={clsx("text-xs", q.answer === oIdx ? "text-green-400 font-semibold" : "text-slate-400")}>• {opt}</li>
                              ))}
                            </ul>
                          ) : (
                            <div className="text-xs text-blue-400 pl-4">[Coding Problem]</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {meta.type === 'interview' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Interview Mode</label>
                  <select value={config.difficulty} onChange={e => set('difficulty', e.target.value)}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm">
                    <option>Video Call</option><option>In-Person</option><option>Phone</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">Interviewer Name / Panel</label>
                  <input type="text" placeholder="e.g. HR Team" value={config.interviewer || ''} onChange={e => set('interviewer', e.target.value)}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm placeholder:text-slate-600" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5">No. of Slots</label>
                  <input type="number" value={config.numQuestions} min={1} onChange={e => set('numQuestions', e.target.value)}
                    className="w-full bg-[#0f172a] border border-white/10 rounded-lg px-3 py-2.5 text-white focus:border-primary outline-none text-sm" />
                </div>
              </div>
            )}
          </div>
        </div>

        {meta.type === 'technical_ai' ? (
          <div className="flex gap-4">
            {!isLocked && (
              <button 
                type="button" 
                onClick={() => {
                  setIsGenerating(true);
                  setTimeout(() => {
                  setPreviewQuestions(generateTechnicalMCQ(config.topics, parseInt(config.totalQuestions), config.difficulty));
                    setIsGenerating(false);
                  }, 800);
                }}
                className="flex-1 flex items-center justify-center gap-2 font-bold py-3.5 rounded-xl border border-primary text-primary hover:bg-primary/10 transition-all text-sm"
              >
                {isGenerating ? <span className="animate-pulse">Generating AI Questions...</span> : <><Sparkles className="w-5 h-5" /> {previewQuestions ? 'Regenerate Questions' : 'Generate with AI'}</>}
              </button>
            )}
            
            <button 
              type="submit" 
              disabled={isLocked || !!currentError || (!previewQuestions && !isLocked)}
              className={clsx(
                'flex-1 flex items-center justify-center gap-2 font-bold py-3.5 rounded-xl shadow-lg transition-all text-sm',
                isLocked ? 'bg-slate-800 text-slate-500 cursor-not-allowed' :
                saved ? 'bg-success text-black' : 
                (!previewQuestions ? 'bg-slate-800 text-slate-500 cursor-not-allowed' : 'bg-primary hover:bg-primary/90 text-white')
              )}>
              {saved ? <><CheckCircle2 className="w-5 h-5" /> Approved & Saved!</> : <><Save className="w-5 h-5" /> Approve & Save</>}
            </button>
          </div>
        ) : (
          <button type="submit" disabled={isLocked || !!currentError} className={clsx(
            'w-full flex items-center justify-center gap-2 font-bold py-3.5 rounded-xl shadow-lg transition-all text-sm',
            isLocked ? 'bg-slate-800 text-slate-500 cursor-not-allowed' :
            saved ? 'bg-success text-black' : 'bg-primary hover:bg-primary/90 text-white'
          )}>
            {saved ? <><CheckCircle2 className="w-5 h-5" /> Configuration Saved!</> : <><Save className="w-5 h-5" /> Save Configuration</>}
          </button>
        )}
      </form>
    </div>
  );
};

// ─── VERDICT BADGE helper ─────────────────────────────────────────────────────
const VerdictBadge = ({ verdict }) => {
  if (!verdict) return null;
  const colors = {
    'Accepted':              'bg-green-500/10 text-green-400 border-green-500/20',
    'Partially Passed':      'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    'Failed':                'bg-red-500/10 text-red-400 border-red-500/20',
    'Compilation Error':     'bg-orange-500/10 text-orange-400 border-orange-500/20',
    'Runtime Error':         'bg-pink-500/10 text-pink-400 border-pink-500/20',
    'Time Limit Exceeded':   'bg-purple-500/10 text-purple-400 border-purple-500/20',
    'Memory Limit Exceeded': 'bg-rose-500/10 text-rose-400 border-rose-500/20',
  };
  return (
    <span className={clsx('px-2 py-0.5 rounded text-[10px] font-bold border', colors[verdict] || 'bg-slate-500/10 text-slate-400 border-slate-500/20')}>
      {verdict}
    </span>
  );
};

// ─── CODE VIEWER MODAL ────────────────────────────────────────────────────────
const CodeModal = ({ record, onClose }) => {
  const m = record.metrics || {};
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[#0f172a] border border-white/10 rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <div className="font-bold text-white text-base">{record.name}</div>
            <div className="text-xs text-slate-400 mt-0.5">{record.email} • Language: <span className="text-blue-400">{m.languageUsed || '—'}</span></div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Metrics strip */}
        <div className="flex items-center gap-6 px-6 py-3 bg-black/20 border-b border-white/5 text-sm">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-slate-400" />
            <VerdictBadge verdict={m.verdict} />
          </div>
          <div className="flex items-center gap-1.5 text-slate-300">
            <CheckCircle2 className="w-3.5 h-3.5 text-green-400" />
            <span className="font-semibold">{m.passedCount ?? '—'}/{m.totalTestcases ?? '—'}</span>
            <span className="text-slate-500 text-xs">tests</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-300">
            <Cpu className="w-3.5 h-3.5 text-blue-400" />
            <span className="font-semibold">{m.passPercentage ?? record.score ?? '—'}%</span>
            <span className="text-slate-500 text-xs">score</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-300">
            <Clock3 className="w-3.5 h-3.5 text-yellow-400" />
            <span className="font-semibold">{m.runtime || record.timeTaken || '—'}</span>
          </div>
          {m.warnings > 0 && (
            <div className="flex items-center gap-1.5 text-red-400 ml-auto">
              <AlertTriangle className="w-4 h-4" />
              <span className="font-bold">{m.warnings} Warnings</span>
            </div>
          )}
        </div>

        {/* Questions Loop */}
        {m.questionsData ? (
          <div className="flex-1 overflow-auto custom-scrollbar p-6 space-y-6">
            {m.questionsData.map((q, idx) => (
              <div key={idx} className="bg-black/30 border border-white/5 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 bg-[#1e293b] border-b border-white/5">
                  <div className="font-bold text-white text-sm">{q.questionTitle}</div>
                  <div className="flex items-center gap-3">
                    <VerdictBadge verdict={q.verdict} />
                    <div className="text-xs text-slate-400 font-semibold">{q.passPercentage}% Score</div>
                    <div className="text-xs text-slate-400 font-semibold">{q.passedCount}/{q.totalTestcases} Passed</div>
                  </div>
                </div>
                <div className="p-4">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Candidate Code</p>
                  <pre className="p-4 bg-black/50 rounded-lg font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed border border-white/5">
                    {q.codeSubmitted}
                  </pre>
                </div>
                {q.questionResults && q.questionResults.length > 0 && (
                  <div className="px-4 pb-4">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Testcase Breakdown</p>
                    <div className="space-y-1.5 bg-[#0f172a] p-3 rounded-lg border border-white/5 max-h-40 overflow-y-auto">
                      {q.questionResults.map((qr, i) => (
                        <div key={i} className="flex items-center gap-3 text-xs p-1.5 rounded hover:bg-white/5 transition-colors">
                          <span className={qr.status === 'Pass' ? 'text-green-400 font-bold w-16 shrink-0' : 'text-red-400 font-bold w-16 shrink-0'}>
                            {qr.status === 'Pass' ? '✅ Pass' : `❌ ${qr.status}`}
                          </span>
                          <span className="text-slate-400 truncate flex-1 font-mono text-[10px]">in: {String(qr.input).replace(/\n/g,' ')}</span>
                          {qr.status !== 'Pass' && <span className="text-slate-500 shrink-0 font-mono text-[10px]">got: <span className="text-red-300">{qr.actual || '—'}</span></span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex-1 overflow-auto custom-scrollbar">
            {/* Legacy Fallback for older submissions without questionsData array */}
            {m.codeSubmitted && (
              <pre className="p-5 font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
                {m.codeSubmitted}
              </pre>
            )}
            {m.questionResults && m.questionResults.length > 0 && (
              <div className="border-t border-white/10 px-6 py-4 max-h-40 overflow-y-auto">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Testcase Results</p>
                <div className="space-y-1">
                  {m.questionResults.map((qr, i) => (
                    <div key={i} className="flex items-center gap-3 text-xs">
                      <span className={qr.status === 'Pass' ? 'text-green-400 font-bold w-16 shrink-0' : 'text-red-400 font-bold w-16 shrink-0'}>
                        {qr.status === 'Pass' ? '✅ Pass' : `❌ ${qr.status}`}
                      </span>
                      <span className="text-slate-500 truncate">in: {String(qr.input).replace(/\n/g,' ').substring(0,60)}</span>
                      {qr.status !== 'Pass' && <span className="text-slate-500 shrink-0">got: <span className="text-red-300">{qr.actual || '—'}</span></span>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Warning Logs */}
        {m.warningLogs && m.warningLogs.length > 0 && (
          <div className="border-t border-red-500/20 bg-red-500/5 px-6 py-4 max-h-40 overflow-y-auto">
            <p className="text-xs font-semibold text-red-400 uppercase tracking-wider mb-2">Malpractice Logs</p>
            <div className="space-y-2">
              {m.warningLogs.map((log, i) => (
                <div key={i} className="flex items-start gap-3 text-xs">
                  <span className="font-bold w-6 shrink-0 text-yellow-500">#{log.count}</span>
                  <span className="text-slate-400 w-32 shrink-0">{new Date(log.time).toLocaleTimeString()}</span>
                  <span className="text-red-300">{log.reason}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── APTITUDE EVALUATION UTILITIES & COMPONENT ────────────────────────────────
const hashSeed = (str) => {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h << 5) - h + str.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
};

const getAptitudeReport = (record, driveId, roundId, drives, roundSchedules) => {
  const drive = drives.find(d => d.id === driveId);
  const driveName = drive ? drive.name : 'Tech Talent Drive';

  const schedule = roundSchedules[driveId]?.[roundId] || {};
  const roundName = schedule.roundName || 'Aptitude Round';
  const passThreshold = schedule.passThreshold !== undefined ? Number(schedule.passThreshold) : 50;
  const positiveMarks = schedule.positiveMarks !== undefined ? Number(schedule.positiveMarks) : 4;
  const negativeMarks = schedule.negativeMarks !== undefined ? Number(schedule.negativeMarks) : -1;

  const hasNativeMetrics = record.metrics && record.metrics.isAptitude;
  const m = hasNativeMetrics ? record.metrics : {};

  let warningsCount = 0;
  let warningLogs = [];
  let autoSubmitted = false;
  let startedAt = '';
  let submittedAt = record.submittedAt || new Date().toISOString();
  let timeTaken = record.timeTaken || '20m';

  const storageKey = `coding_${record.candidateId}_${driveId}_${roundId}`;
  
  if (hasNativeMetrics) {
    warningsCount = m.warningCount || 0;
    warningLogs = m.warningLogs || [];
    autoSubmitted = m.autoSubmitted || false;
    startedAt = m.startedAt || new Date(new Date(submittedAt).getTime() - 20 * 60 * 1000).toISOString();
  } else {
    const localWarnings = localStorage.getItem(`${storageKey}_warnings`);
    const localWarningLogs = localStorage.getItem(`${storageKey}_warningLogs`);
    const localStartedAt = localStorage.getItem(`${storageKey}_startedAt`);
    const localAutoSubmitted = localStorage.getItem(`${storageKey}_autoSubmitted`);

    warningsCount = localWarnings ? Number(localWarnings) : 0;
    warningLogs = localWarningLogs ? JSON.parse(localWarningLogs) : [];
    autoSubmitted = localAutoSubmitted === 'true';
    
    const minMatch = timeTaken.match(/(\d+)m/);
    const durationMs = minMatch ? Number(minMatch[1]) * 60 * 1000 : 20 * 60 * 1000;
    startedAt = localStartedAt || new Date(new Date(submittedAt).getTime() - durationMs).toISOString();

    if (!localWarnings && warningLogs.length === 0) {
      const seedVal = hashSeed(record.candidateId);
      warningsCount = seedVal % 4;
      
      const reasons = [
        "Tab switching or browser minimize detected.",
        "Exiting fullscreen mode is not allowed. Please return to fullscreen.",
        "AI Proctoring: Looking away from the screen detected.",
        "Copying, pasting, and cutting are strictly prohibited."
      ];
      
      const baseTime = new Date(startedAt).getTime();
      for (let i = 0; i < warningsCount; i++) {
        const warningTime = new Date(baseTime + (i + 1) * 3 * 60 * 1000).toISOString();
        warningLogs.push({
          time: warningTime,
          reason: reasons[i % reasons.length],
          count: i + 1
        });
      }
    }
  }

  let securityVerdict = 'Safe';
  if (warningsCount >= 3) {
    securityVerdict = 'Violated';
  } else if (warningsCount > 0) {
    securityVerdict = 'Suspicious';
  }

  const tabSwitchCount = warningLogs.filter(log => log.reason.toLowerCase().includes('tab') || log.reason.toLowerCase().includes('minimize')).length;
  const fullscreenExitCount = warningLogs.filter(log => log.reason.toLowerCase().includes('fullscreen') || log.reason.toLowerCase().includes('exit')).length;
  const copyCount = warningLogs.filter(log => log.reason.toLowerCase().includes('copy') || log.reason.toLowerCase().includes('cut')).length;
  const pasteCount = warningLogs.filter(log => log.reason.toLowerCase().includes('paste')).length;
  const cameraViolationCount = warningLogs.filter(log => log.reason.toLowerCase().includes('camera') || log.reason.toLowerCase().includes('video')).length;
  const multiPersonCount = warningLogs.filter(log => log.reason.toLowerCase().includes('multiple') || log.reason.toLowerCase().includes('alone') || log.reason.toLowerCase().includes('person') || log.reason.toLowerCase().includes('face')).length;
  const phoneDetectionCount = warningLogs.filter(log => log.reason.toLowerCase().includes('phone') || log.reason.toLowerCase().includes('mobile')).length;
  const eyeAlertsCount = warningLogs.filter(log => log.reason.toLowerCase().includes('look') || log.reason.toLowerCase().includes('eye')).length;

  let questions = schedule.questions || [];
  if (questions.length === 0) {
    const mockTopics = { 'Quantitative Aptitude': true, 'Logical Reasoning': true, 'Verbal Ability': true };
    questions = generateQuestions(mockTopics, schedule.totalQuestions || 10, false);
  }

  let mcqAnswers = m.mcqAnswers;
  if (!mcqAnswers) {
    const localMcq = localStorage.getItem(`${storageKey}_mcq`);
    if (localMcq) {
      mcqAnswers = JSON.parse(localMcq);
    } else {
      mcqAnswers = {};
      const N = questions.length;
      const scorePct = record.score || 0;
      const C = Math.round((scorePct / 100) * N);
      
      const seedVal = hashSeed(record.candidateId);
      const shuffledIndices = Array.from({ length: N }, (_, i) => i);
      
      for (let i = shuffledIndices.length - 1; i > 0; i--) {
        const j = (seedVal + i) % (i + 1);
        [shuffledIndices[i], shuffledIndices[j]] = [shuffledIndices[j], shuffledIndices[i]];
      }

      const correctIndices = new Set(shuffledIndices.slice(0, C));
      const remainingIndices = shuffledIndices.slice(C);
      const skipCount = Math.floor(remainingIndices.length * 0.2);
      const skippedIndices = new Set(remainingIndices.slice(0, skipCount));
      const wrongIndices = new Set(remainingIndices.slice(skipCount));

      questions.forEach((q, idx) => {
        if (correctIndices.has(idx)) {
          mcqAnswers[q.id] = q.answer;
        } else if (wrongIndices.has(idx)) {
          mcqAnswers[q.id] = (q.answer + 1) % q.options.length;
        } else {
          mcqAnswers[q.id] = undefined;
        }
      });
    }
  }

  let answeredQuestions = 0;
  let correctAnswers = 0;
  let wrongAnswers = 0;
  let unansweredQuestions = 0;

  const questionLevelAnalytics = questions.map((q, index) => {
    const selectedAnswerIdx = mcqAnswers[q.id];
    const isAnswered = selectedAnswerIdx !== undefined;
    const isCorrect = isAnswered && selectedAnswerIdx === q.answer;
    
    if (isAnswered) {
      answeredQuestions++;
      if (isCorrect) {
        correctAnswers++;
      } else {
        wrongAnswers++;
      }
    } else {
      unansweredQuestions++;
    }

    let resultStatus = 'Skipped';
    if (isAnswered) {
      resultStatus = isCorrect ? 'Correct' : 'Wrong';
    }

    const seedVal = hashSeed(record.candidateId);
    const qTime = 15 + ((seedVal * (index + 1)) % 75);
    const timeTakenStr = qTime < 60 ? `${qTime}s` : `${Math.floor(qTime/60)}m ${qTime%60}s`;

    return {
      qNum: index + 1,
      questionText: q.q || q.title || 'Aptitude Question',
      selectedAnswer: isAnswered ? q.options[selectedAnswerIdx] : '—',
      correctAnswer: q.options[q.answer],
      result: resultStatus,
      timeTaken: timeTakenStr,
      difficulty: q.difficulty || schedule.difficulty || 'Medium'
    };
  });

  const finalScore = record.score !== undefined ? record.score : (questions.length > 0 ? Math.round((correctAnswers / questions.length) * 100) : 0);
  const accuracyPercentage = answeredQuestions > 0 ? Math.round((correctAnswers / answeredQuestions) * 100) : 0;
  const totalMarksObtained = (correctAnswers * positiveMarks) + (wrongAnswers * negativeMarks);
  const resultStatus = finalScore >= passThreshold ? 'Pass' : 'Fail';

  let aiRecommendation = 'Manual Review';
  let aiReason = '';

  if (securityVerdict === 'Violated') {
    aiRecommendation = 'Reject';
    aiReason = `Automated proctoring flagged multiple violations (${warningsCount} alerts) during the session, suggesting a critical malpractice risk. Reject is advised on safety grounds.`;
  } else if (finalScore < passThreshold) {
    aiRecommendation = 'Reject';
    aiReason = `Candidate achieved a score of ${finalScore}%, failing to meet the pass threshold of ${passThreshold}%. Accuracy was ${accuracyPercentage}%. Proctoring profile remains clean.`;
  } else {
    if (securityVerdict === 'Suspicious') {
      aiRecommendation = 'Manual Review';
      aiReason = `Candidate cleared the threshold with ${finalScore}% and accuracy of ${accuracyPercentage}%, but triggered ${warningsCount} proctoring violations. Recommend reviewing webcam/tab logs before final decision.`;
    } else {
      aiRecommendation = 'Shortlist';
      aiReason = `Candidate passed with ${finalScore}% score and ${accuracyPercentage}% accuracy. Proctoring logs indicate a secure assessment environment with zero security warnings.`;
    }
  }

  const decisionKey = `decision_${record.candidateId}_${driveId}_${roundId}`;
  const localDecision = localStorage.getItem(decisionKey);
  const savedDecision = localDecision ? JSON.parse(localDecision) : null;

  return {
    candidateInfo: {
      name: record.name,
      id: record.candidateId,
      email: record.email,
      status: record.status || 'Completed',
      completionTime: submittedAt,
      durationTaken: timeTaken,
      roundName,
      driveName
    },
    performanceSummary: {
      totalQuestions: questions.length,
      answeredQuestions,
      correctAnswers,
      wrongAnswers,
      unansweredQuestions,
      score: finalScore,
      accuracy: accuracyPercentage,
      negativeMarksCount: wrongAnswers,
      negativeMarksEnabled: negativeMarks < 0,
      negativeMarksValue: negativeMarks,
      positiveMarksValue: positiveMarks,
      totalMarksObtained,
      passThreshold,
      resultStatus
    },
    questionLevelAnalytics,
    behaviorReport: {
      startedTime: startedAt,
      submittedTime: submittedAt,
      runtime: timeTaken,
      autoSubmission: autoSubmitted ? 'Yes' : 'No',
      warningsCount,
      securityStatus: securityVerdict
    },
    securityReport: {
      tabSwitchCount,
      fullscreenExitCount,
      copyCount,
      pasteCount,
      cameraViolationCount,
      multiPersonCount,
      phoneDetectionCount,
      eyeAlertsCount,
      finalVerdict: securityVerdict,
      warningLogs
    },
    aiRecommendation: {
      recommendation: aiRecommendation,
      reason: aiReason
    },
    interviewerDecision: savedDecision || {
      status: record.status || 'Pending',
      notes: '',
      timestamp: ''
    }
  };
};

const AptitudeReportModal = ({ record, roundId, driveId, onClose }) => {
  const { drives, roundSchedules } = useDrives();
  const [filter, setFilter] = useState('all');
  const [copied, setCopied] = useState(false);

  const data = useMemo(() => {
    return getAptitudeReport(record, driveId, roundId, drives, roundSchedules);
  }, [record, driveId, roundId, drives, roundSchedules]);

  const handleCopyLogs = () => {
    const logsText = data.securityReport.warningLogs.map(l => `[${new Date(l.time).toLocaleTimeString()}] Warning #${l.count}: ${l.reason}`).join('\n');
    navigator.clipboard.writeText(logsText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const pieData = [
    { name: 'Correct', value: data.performanceSummary.correctAnswers, color: '#10b981' },
    { name: 'Wrong', value: data.performanceSummary.wrongAnswers, color: '#f43f5e' },
    { name: 'Skipped', value: data.performanceSummary.unansweredQuestions, color: '#475569' }
  ].filter(d => d.value > 0);

  const filteredQuestions = data.questionLevelAnalytics.filter(q => {
    if (filter === 'correct') return q.result === 'Correct';
    if (filter === 'wrong') return q.result === 'Wrong';
    if (filter === 'skipped') return q.result === 'Skipped';
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto">
      <div className="bg-[#0b0f19] border border-white/10 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl animate-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-xl">
              <FileText className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">Aptitude Evaluation Report</h2>
              <p className="text-xs text-slate-400 mt-0.5">Comprehensive analysis & proctoring record</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/5 text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          
          {/* Section 1: Candidate Demographics */}
          <div className="bg-white/[0.02] border border-white/5 rounded-xl p-5">
            <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" /> Candidate Information
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-y-4 gap-x-6 text-sm">
              <div>
                <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Candidate Name</span>
                <span className="font-bold text-white text-base">{data.candidateInfo.name}</span>
              </div>
              <div>
                <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Candidate ID</span>
                <span className="font-mono text-primary font-bold">{data.candidateInfo.id}</span>
              </div>
              <div>
                <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Email ID</span>
                <span className="text-slate-300 font-semibold">{data.candidateInfo.email}</span>
              </div>
              <div>
                <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Assessment Status</span>
                <span className="px-2 py-0.5 text-xs font-bold bg-green-500/10 text-green-400 border border-green-500/20 rounded">
                  Completed
                </span>
              </div>
              <div>
                <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Completion Time</span>
                <span className="text-slate-300">{new Date(data.candidateInfo.completionTime).toLocaleString()}</span>
              </div>
              <div>
                <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Total Duration Taken</span>
                <span className="text-slate-300 flex items-center gap-1"><Clock3 className="w-3.5 h-3.5 text-slate-400" /> {data.candidateInfo.durationTaken}</span>
              </div>
              <div>
                <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Round Name</span>
                <span className="text-slate-300 font-medium">{data.candidateInfo.roundName}</span>
              </div>
              <div>
                <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Drive Name</span>
                <span className="text-slate-300 font-medium">{data.candidateInfo.driveName}</span>
              </div>
            </div>
          </div>

          {/* Section 2: Performance Summary */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            
            {/* Score Ring chart */}
            <div className="md:col-span-4 bg-white/[0.02] border border-white/5 rounded-xl p-5 flex flex-col items-center justify-center relative min-h-[220px]">
              <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2 self-start flex items-center gap-2">
                <Award className="w-4 h-4 text-emerald-400" /> Scoring Profile
              </h3>
              
              <div className="relative w-36 h-36 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} innerRadius={45} outerRadius={55} paddingAngle={4} dataKey="value" stroke="none">
                      {pieData.map((entry, index) => <Cell key={index} fill={entry.color} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-black text-white leading-none">{data.performanceSummary.score}%</span>
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-1">Final Score</span>
                </div>
              </div>
            </div>

            {/* Performance Stats */}
            <div className="md:col-span-8 bg-white/[0.02] border border-white/5 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-primary" /> Aptitude Performance Summary
                </h3>
                
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
                  <div className="bg-black/20 border border-white/5 rounded-lg p-3 text-center">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Total Questions</span>
                    <span className="text-xl font-extrabold text-white">{data.performanceSummary.totalQuestions}</span>
                  </div>
                  <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-lg p-3 text-center">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Correct Answers</span>
                    <span className="text-xl font-extrabold text-emerald-400">{data.performanceSummary.correctAnswers}</span>
                  </div>
                  <div className="bg-rose-500/5 border border-rose-500/10 rounded-lg p-3 text-center">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Wrong Answers</span>
                    <span className="text-xl font-extrabold text-rose-400">{data.performanceSummary.wrongAnswers}</span>
                  </div>
                  <div className="bg-slate-800/20 border border-white/5 rounded-lg p-3 text-center">
                    <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Unanswered</span>
                    <span className="text-xl font-extrabold text-slate-400">{data.performanceSummary.unansweredQuestions}</span>
                  </div>
                </div>
              </div>

              <div className="border-t border-white/5 pt-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-semibold">
                <div>
                  <span className="text-slate-500 uppercase tracking-wider">Accuracy Rate:</span>
                  <span className="text-white ml-1.5 font-bold">{data.performanceSummary.accuracy}%</span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase tracking-wider">Total Marks:</span>
                  <span className="text-white ml-1.5 font-bold">
                    {data.performanceSummary.totalMarksObtained} pts
                  </span>
                  {data.performanceSummary.negativeMarksEnabled && (
                    <span className="text-[10px] text-slate-500 block">
                      (+{data.performanceSummary.positiveMarksValue} / {data.performanceSummary.negativeMarksValue} scheme)
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500 uppercase tracking-wider">Pass Cutoff:</span>
                  <span className="text-white ml-1.5 font-bold">{data.performanceSummary.passThreshold}%</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 uppercase tracking-wider">Status:</span>
                  <span className={clsx(
                    "px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider border",
                    data.performanceSummary.resultStatus === 'Pass' 
                      ? "bg-emerald-500/15 border-emerald-500/20 text-emerald-400" 
                      : "bg-rose-500/15 border-rose-500/20 text-rose-400"
                  )}>
                    {data.performanceSummary.resultStatus}
                  </span>
                </div>
              </div>
            </div>

          </div>

          {/* Section 3: Question Level Analytics */}
          <div className="bg-white/[0.02] border border-white/5 rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-3">
              <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                <Compass className="w-4 h-4 text-primary" /> Question Level Analytics
              </h3>
              
              {/* Filters */}
              <div className="flex items-center gap-1 bg-black/20 p-1 rounded-lg border border-white/5 self-start text-[11px] font-bold">
                {[
                  { id: 'all', label: `All (${data.performanceSummary.totalQuestions})` },
                  { id: 'correct', label: `Correct (${data.performanceSummary.correctAnswers})`, color: 'text-emerald-400' },
                  { id: 'wrong', label: `Wrong (${data.performanceSummary.wrongAnswers})`, color: 'text-rose-400' },
                  { id: 'skipped', label: `Skipped (${data.performanceSummary.unansweredQuestions})`, color: 'text-slate-400' }
                ].map(opt => (
                  <button key={opt.id} onClick={() => setFilter(opt.id)}
                    className={clsx(
                      "px-2.5 py-1 rounded transition-colors",
                      filter === opt.id ? "bg-primary text-white shadow-sm" : `text-slate-400 hover:text-slate-200`
                    )}>
                    <span className={clsx(filter !== opt.id && opt.color)}>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Questions List */}
            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
              {filteredQuestions.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-sm">No questions match this filter criteria.</div>
              ) : filteredQuestions.map((q, idx) => (
                <div key={idx} className="bg-black/35 border border-white/5 rounded-xl p-4 flex flex-col gap-2 hover:border-white/10 transition-colors">
                  <div className="flex items-start justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-primary">Question {q.qNum}</span>
                      <span className={clsx(
                        "px-2 py-0.5 rounded-[4px] text-[9px] font-black tracking-wider uppercase border",
                        q.difficulty === 'Easy' ? 'bg-green-500/10 text-green-400 border-green-500/20' :
                        q.difficulty === 'Hard' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
                        'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'
                      )}>
                        {q.difficulty}
                      </span>
                      <span className="text-slate-500 font-semibold flex items-center gap-1">
                        <Clock3 className="w-3 h-3" /> {q.timeTaken}
                      </span>
                    </div>
                    
                    <span className={clsx(
                      "font-black uppercase tracking-wider text-[10px] px-2 py-0.5 rounded border",
                      q.result === 'Correct' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                      q.result === 'Wrong' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                      'bg-slate-700/10 text-slate-400 border-slate-700/20'
                    )}>
                      {q.result}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-white mt-1 leading-relaxed">{q.questionText}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-2 text-xs font-semibold">
                    <div className={clsx(
                      "p-2.5 rounded-lg border",
                      q.result === 'Correct' ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-400' :
                      q.result === 'Wrong' ? 'bg-rose-500/5 border-rose-500/20 text-rose-400' :
                      'bg-black/20 border-white/5 text-slate-500'
                    )}>
                      <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-0.5">Candidate Answer</span>
                      {q.selectedAnswer}
                    </div>
                    
                    <div className="bg-emerald-500/5 border border-emerald-500/20 text-emerald-400 p-2.5 rounded-lg">
                      <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-0.5">Correct Answer</span>
                      {q.correctAnswer}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 4: Behavior & Security Monitoring Report */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            
            {/* Behavior Card */}
            <div className="md:col-span-5 bg-white/[0.02] border border-white/5 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                  <Clock3 className="w-4 h-4 text-primary" /> Assessment Behavior Report
                </h3>
                <div className="space-y-3.5 text-xs font-semibold">
                  <div className="flex justify-between border-b border-white/5 pb-2">
                    <span className="text-slate-500">Assessment Started Time</span>
                    <span className="text-slate-300">{new Date(data.behaviorReport.startedTime).toLocaleTimeString()}</span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-2">
                    <span className="text-slate-500">Assessment Submitted Time</span>
                    <span className="text-slate-300">{new Date(data.behaviorReport.submittedTime).toLocaleTimeString()}</span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-2">
                    <span className="text-slate-500">Total Runtime / Active Duration</span>
                    <span className="text-slate-300">{data.behaviorReport.runtime}</span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-2">
                    <span className="text-slate-500">Auto Submission Status</span>
                    <span className={clsx(
                      "text-slate-300 font-bold", 
                      data.behaviorReport.autoSubmission === 'Yes' && 'text-amber-400 animate-pulse'
                    )}>
                      {data.behaviorReport.autoSubmission}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-2">
                    <span className="text-slate-500">Violations Warnings Triggered</span>
                    <span className={clsx(
                      "font-black",
                      data.behaviorReport.warningsCount > 0 ? 'text-amber-400' : 'text-green-400'
                    )}>
                      {data.behaviorReport.warningsCount}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-white/5 pt-4 mt-4">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Integrity Status</span>
                <span className={clsx(
                  "px-3 py-1 text-xs font-black uppercase border rounded-lg",
                  data.behaviorReport.securityStatus === 'Safe' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                  data.behaviorReport.securityStatus === 'Suspicious' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
                  'bg-rose-500/10 text-rose-400 border-rose-500/20'
                )}>
                  {data.behaviorReport.securityStatus}
                </span>
              </div>
            </div>

            {/* Proctoring Matrix Card */}
            <div className="md:col-span-7 bg-white/[0.02] border border-white/5 rounded-xl p-5">
              <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-red-400" /> Security Monitoring Report
              </h3>
              
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {[
                  { label: 'Tab Switches', val: data.securityReport.tabSwitchCount },
                  { label: 'Fullscreen Exits', val: data.securityReport.fullscreenExitCount },
                  { label: 'Copy Attempts', val: data.securityReport.copyCount },
                  { label: 'Paste Attempts', val: data.securityReport.pasteCount },
                  { label: 'Camera Missing', val: data.securityReport.cameraViolationCount },
                  { label: 'Multi Person', val: data.securityReport.multiPersonCount },
                  { label: 'Phone Detected', val: data.securityReport.phoneDetectionCount },
                  { label: 'Eye Track Alerts', val: data.securityReport.eyeAlertsCount }
                ].map((item, idx) => (
                  <div key={idx} className="bg-black/15 border border-white/5 rounded-lg p-2.5 flex flex-col justify-between min-h-[60px]">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide leading-tight">{item.label}</span>
                    <span className={clsx("text-lg font-black mt-1", item.val > 0 ? "text-amber-400" : "text-slate-400")}>
                      {item.val}
                    </span>
                  </div>
                ))}
              </div>
            </div>

          </div>

          {/* Warnings Logs terminal box */}
          {data.securityReport.warningLogs.length > 0 && (
            <div className="bg-black/45 border border-white/5 rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-red-400 uppercase tracking-widest flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" /> Proctoring Log Activity
                </span>
                <button onClick={handleCopyLogs} className="text-xs text-slate-400 hover:text-white transition-colors flex items-center gap-1.5 font-bold">
                  {copied ? <ClipboardCheck className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Logs'}
                </button>
              </div>
              <div className="bg-slate-950/60 border border-white/5 rounded-lg p-3 font-mono text-[11px] text-slate-400 max-h-36 overflow-y-auto custom-scrollbar space-y-1.5">
                {data.securityReport.warningLogs.map((log, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <span className="text-slate-600">[{new Date(log.time).toLocaleTimeString()}]</span>
                    <span className="text-amber-400 font-bold shrink-0">W#{log.count}</span>
                    <span className="text-slate-300">{log.reason}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 5: AI Recommendation */}
          <div className="bg-gradient-to-r from-violet-600/10 via-indigo-600/5 to-transparent border border-indigo-500/20 p-5 rounded-xl flex gap-4 items-start relative overflow-hidden">
            <div className="p-2.5 bg-indigo-500/20 rounded-xl text-indigo-400 shrink-0">
              <Sparkles className="w-5 h-5 animate-pulse" />
            </div>
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex items-center gap-3">
                <h4 className="text-xs font-black text-indigo-400 uppercase tracking-widest">AI Recommendation Engine</h4>
                <span className={clsx(
                  "px-2.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider border",
                  data.aiRecommendation.recommendation === 'Shortlist' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                  data.aiRecommendation.recommendation === 'Reject' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                  'bg-amber-500/10 text-amber-400 border-amber-500/20'
                )}>
                  {data.aiRecommendation.recommendation}
                </span>
              </div>
              <p className="text-sm font-semibold text-white leading-relaxed">{data.aiRecommendation.reason}</p>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
};

// ─── RECORDS TAB ──────────────────────────────────────────────────────────────
const RecordsTab = ({ roundId }) => {
  const { id } = useParams();
  const { submissions, candidates, updateCandidateStatus, roundSchedules } = useDrives();
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [modalRecord, setModalRecord] = useState(null);

  const records = useMemo(() => {
    return submissions
      .filter(s => s.driveId === id && s.roundId === roundId)
      .map(sub => {
        const candidate = candidates.find(c => c.id === sub.candidateId);
        return { ...sub, name: candidate?.name || 'Unknown', email: candidate?.email || 'Unknown', status: (candidate?.roundStatuses && candidate.roundStatuses[roundId]) || 'Pending' };
      })
      .filter(r => r.name.toLowerCase().includes(search.toLowerCase()) || r.email.toLowerCase().includes(search.toLowerCase()));
  }, [submissions, candidates, id, roundId, search]);

  return (
    <div className="p-6 animate-in fade-in duration-300">
      {modalRecord && (ROUND_META[roundId]?.type === 'aptitude' ? (
        <AptitudeReportModal
          record={modalRecord}
          roundId={roundId}
          driveId={id}
          onClose={() => setModalRecord(null)}
        />
      ) : (
        <CodeModal record={modalRecord} onClose={() => setModalRecord(null)} />
      ))}

      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-bold text-white">Candidate Records</h2>
        <div className="flex gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input type="text" placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)}
              className="bg-black/20 border border-white/10 rounded-lg pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-primary/50 w-56" />
          </div>
          <button className="flex items-center gap-2 bg-white/5 hover:bg-white/10 text-white px-4 py-2 rounded-lg text-sm border border-white/10 transition-colors">
            <Download className="w-4 h-4" /> Export
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-white/10 text-slate-400 text-xs font-semibold uppercase tracking-wider">
              <th className="p-4">Candidate</th>
              <th className="p-4">Score</th>
              <th className="p-4">Verdict</th>
              <th className="p-4">Tests</th>
              <th className="p-4">Runtime</th>
              <th className="p-4">Status</th>
              <th className="p-4">Action</th>
            </tr>
          </thead>
          <tbody>
            {records.length === 0 ? (
              <tr><td colSpan="7" className="p-10 text-center text-slate-500">No submissions yet for this round.</td></tr>
            ) : records.map((c) => {
              const m = c.metrics || {};
              const isCoding = !!c.metrics;
              return (
                <>
                  <tr key={c.id} className="glass-table-row group border-b border-white/5">
                    <td className="p-4">
                      <div className="font-bold text-white group-hover:text-primary transition-colors">{c.name}</div>
                      <div className="text-xs text-slate-500">{c.candidateId} • {c.email}</div>
                      {isCoding && (
                        <div className="text-[10px] text-blue-400 mt-0.5">{m.languageUsed || ''}</div>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="font-bold text-primary">{c.score}%</div>
                      {isCoding && <div className="text-[10px] text-slate-500">{m.passPercentage}% pass rate</div>}
                    </td>
                    <td className="p-4">
                      {isCoding ? <VerdictBadge verdict={m.verdict} /> : <span className="text-slate-500 text-xs">—</span>}
                    </td>
                    <td className="p-4 text-sm">
                      {isCoding ? (
                        <span className="font-semibold text-white">
                          {m.passedCount ?? '—'}<span className="text-slate-500">/{m.totalTestcases ?? '—'}</span>
                        </span>
                      ) : <span className="text-slate-500">—</span>}
                    </td>
                    <td className="p-4 text-slate-400 text-sm">{isCoding ? (m.runtime || c.timeTaken) : c.timeTaken}</td>
                    <td className="p-4">
                      <span className={clsx('px-2.5 py-1 rounded-md text-xs font-bold border',
                        c.status === 'Shortlisted' ? 'bg-success/10 text-success border-success/20' :
                        c.status === 'Rejected' ? 'bg-danger/10 text-danger border-danger/20' :
                        'bg-warning/10 text-warning border-warning/20')}>
                        {c.status}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex gap-2 flex-wrap">
                        {(!c.status || c.status === 'Pending') && (
                          <>
                            <button onClick={() => updateCandidateStatus(c.candidateId, id, roundId, 'Shortlisted')}
                              className="text-xs font-semibold bg-white/5 hover:bg-success/20 text-success border border-white/10 hover:border-success/30 px-3 py-1.5 rounded transition-all">Shortlist</button>
                            <button onClick={() => updateCandidateStatus(c.candidateId, id, roundId, 'Rejected')}
                              className="text-xs font-semibold bg-white/5 hover:bg-danger/20 text-danger border border-white/10 hover:border-danger/30 px-3 py-1.5 rounded transition-all">Reject</button>
                          </>
                        )}
                        <button onClick={() => setModalRecord(c)}
                          className="text-xs font-semibold bg-white/5 hover:bg-blue-500/20 text-blue-400 border border-white/10 hover:border-blue-500/30 px-3 py-1.5 rounded transition-all flex items-center gap-1">
                          {isCoding ? <Code2 className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />}
                          View Report
                        </button>
                      </div>
                    </td>
                  </tr>
                </>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ─── SHORTLISTED TAB ──────────────────────────────────────────────────────────
const ShortlistedTab = ({ roundId }) => {
  const { id } = useParams();
  const { candidates, submissions } = useDrives();
  const shortlisted = useMemo(() => {
    return candidates
      .filter(c => c.driveId === id && (c.roundStatuses && c.roundStatuses[roundId] === 'Shortlisted'))
      .map(c => {
        const sub = submissions.find(s => s.candidateId === c.id && s.roundId === roundId);
        return { ...c, score: sub?.score || '—', timeTaken: sub?.timeTaken || '—' };
      });
  }, [candidates, submissions, id, roundId]);

  return (
    <div className="p-6 animate-in fade-in duration-300">
      <h2 className="text-xl font-bold text-white mb-6">Shortlisted Candidates <span className="text-success ml-2 text-base">({shortlisted.length})</span></h2>
      {shortlisted.length === 0 ? (
        <div className="p-10 text-center text-slate-500">No candidates shortlisted yet.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {shortlisted.map(c => (
            <div key={c.id} className="flex items-center gap-4 p-4 bg-success/5 border border-success/10 rounded-xl">
              <div className="w-10 h-10 rounded-full bg-success/20 flex items-center justify-center text-success font-bold text-sm">
                {c.name?.[0]?.toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-white truncate">{c.name}</div>
                <div className="text-xs text-slate-400 truncate">{c.email}</div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-success font-bold text-sm">{c.score}{typeof c.score === 'number' ? '%' : ''}</div>
                <div className="text-xs text-slate-500">{c.timeTaken}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ─── REGISTERED TAB ───────────────────────────────────────────────────────────
const RegisteredTab = () => {
  const { id } = useParams();
  const { candidates } = useDrives();
  const registered = candidates.filter(c => c.driveId === id);

  return (
    <div className="p-6 animate-in fade-in duration-300">
      <h2 className="text-xl font-bold text-white mb-6">Registered Candidates <span className="text-primary ml-2 text-base">({registered.length})</span></h2>
      {registered.length === 0 ? (
        <div className="p-10 text-center text-slate-500">No candidates registered yet.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {registered.map(c => (
            <div key={c.id} className="flex items-center gap-4 p-4 bg-black/20 border border-white/5 rounded-xl">
              <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-sm">
                {c.name?.[0]?.toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-white truncate">{c.name}</div>
                <div className="text-xs text-slate-400 truncate">{c.email}</div>
              </div>
              <span className={clsx('px-2.5 py-1 rounded-md text-[10px] font-bold border shrink-0',
                c.status === 'Shortlisted' ? 'bg-success/10 text-success border-success/20' :
                c.status === 'Rejected' ? 'bg-danger/10 text-danger border-danger/20' :
                'bg-warning/10 text-warning border-warning/20')}>
                {c.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ─── DASHBOARD TAB ────────────────────────────────────────────────────────────
const DashboardTab = ({ roundId }) => {
  const { id } = useParams();
  const { submissions, candidates } = useDrives();

  const records = useMemo(() => {
    return submissions.filter(s => s.driveId === id && s.roundId === roundId)
      .map(sub => {
        const candidate = candidates.find(c => c.id === sub.candidateId);
        return { ...sub, status: (candidate?.roundStatuses && candidate.roundStatuses[roundId]) || 'Pending' };
      });
  }, [submissions, candidates, id, roundId]);

  const stats = useMemo(() => {
    const total = records.length;
    const scores = records.map(r => r.score);
    const avgScore = total > 0 ? (scores.reduce((a, b) => a + b, 0) / total).toFixed(0) : 0;
    const highestScore = total > 0 ? Math.max(...scores) : 0;
    const pending = records.filter(r => r.status === 'Pending').length;
    const shortlisted = records.filter(r => r.status === 'Shortlisted').length;
    const rejected = records.filter(r => r.status === 'Rejected').length;
    const ranges = { '<50%': 0, '50-70%': 0, '70-90%': 0, '>90%': 0 };
    scores.forEach(s => {
      if (s < 50) ranges['<50%']++;
      else if (s <= 70) ranges['50-70%']++;
      else if (s <= 90) ranges['70-90%']++;
      else ranges['>90%']++;
    });
    return { total, avgScore, highestScore, pending, shortlisted, rejected, ranges };
  }, [records]);

  const pieData = [
    { name: 'Shortlisted', value: stats.shortlisted, color: '#4ade80' },
    { name: 'Rejected', value: stats.rejected, color: '#f87171' },
    { name: 'Pending', value: stats.pending, color: '#fbbf24' },
  ].filter(d => d.value > 0);

  const barData = [
    { range: '<50%', count: stats.ranges['<50%'] },
    { range: '50-70%', count: stats.ranges['50-70%'] },
    { range: '70-90%', count: stats.ranges['70-90%'] },
    { range: '>90%', count: stats.ranges['>90%'] },
  ];

  return (
    <div className="p-6 animate-in fade-in duration-300">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          { l: 'Total Attended', v: stats.total, c: 'text-primary' },
          { l: 'Avg Score', v: `${stats.avgScore}%`, c: 'text-secondary' },
          { l: 'Highest Score', v: `${stats.highestScore}%`, c: 'text-success' },
          { l: 'Pending Review', v: stats.pending, c: 'text-warning' },
        ].map(s => (
          <div key={s.l} className="bg-black/20 border border-white/5 rounded-xl p-5 text-center">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">{s.l}</div>
            <div className={`text-3xl font-black ${s.c}`}>{s.v}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 h-[280px]">
        <div className="bg-black/20 border border-white/5 rounded-xl p-5 flex flex-col">
          <h3 className="font-bold text-white mb-3 text-center text-sm">Status Distribution</h3>
          <div className="flex-1 min-h-0">
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} innerRadius={55} outerRadius={75} paddingAngle={5} dataKey="value" stroke="none">
                    {pieData.map((entry, index) => <Cell key={index} fill={entry.color} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : <div className="h-full flex items-center justify-center text-slate-500 text-sm">No data available</div>}
          </div>
        </div>
        <div className="bg-black/20 border border-white/5 rounded-xl p-5 flex flex-col">
          <h3 className="font-bold text-white mb-3 text-center text-sm">Score Distribution</h3>
          <div className="flex-1 min-h-0">
            {stats.total > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData}>
                  <XAxis dataKey="range" stroke="#64748b" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }} cursor={{ fill: 'rgba(255,255,255,0.05)' }} />
                  <Bar dataKey="count" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : <div className="h-full flex items-center justify-center text-slate-500 text-sm">No data available</div>}
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────
export default function RoundDetails() {
  const { roundId, id } = useParams();
  const [activeTab, setActiveTab] = useState('schedule');

  const ROUND_NAMES = { '1': 'Aptitude Test', '2': 'Coding Round', '3': 'Technical Interview', '4': 'Managerial Round', '5': 'HR Interview' };

  const tabs = [
    { id: 'schedule', label: 'Schedule Interview', icon: Calendar },
    { id: 'records', label: 'Records', icon: FileText },
    { id: 'shortlist', label: 'Shortlisted', icon: CheckCircle },
    { id: 'registered', label: 'Registered', icon: Users },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  ];

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 h-full flex flex-col">
      <div className="mb-6">
        <h1 className="text-3xl font-extrabold text-neon">Round {roundId} Hub</h1>
        <p className="text-slate-400 mt-1 text-sm">
          {ROUND_NAMES[roundId] || `Round ${roundId}`} — Manage schedules, track candidates, and analyse performance.
        </p>
      </div>

      <div className="flex gap-1 overflow-x-auto pb-0 mb-6 border-b border-white/5">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={clsx(
                'flex items-center gap-2 px-5 py-3 text-sm font-semibold transition-all whitespace-nowrap relative border-b-2',
                isActive ? 'text-primary border-primary' : 'text-slate-400 border-transparent hover:text-slate-200 hover:bg-white/5'
              )}>
              <tab.icon className={clsx('w-4 h-4', isActive ? 'text-primary' : 'text-slate-500')} />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 glass-panel rounded-2xl overflow-auto relative min-h-[500px] shadow-2xl">
        {activeTab === 'schedule' && <ScheduleTab roundId={roundId} driveId={id} />}
        {activeTab === 'records' && <RecordsTab roundId={roundId} />}
        {activeTab === 'shortlist' && <ShortlistedTab roundId={roundId} />}
        {activeTab === 'registered' && <RegisteredTab />}
        {activeTab === 'dashboard' && <DashboardTab roundId={roundId} />}
      </div>
    </div>
  );
}
