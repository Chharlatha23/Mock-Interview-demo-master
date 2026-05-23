import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, Send, Play, CheckCircle2,
  Clock, AlertTriangle, Terminal, Code2, Loader2, ShieldCheck, Flag, Eraser, BookmarkCheck,
  Mic, MicOff, MessageSquare, X, Menu
} from 'lucide-react';
import Editor from '@monaco-editor/react';
import { useDrives } from '../contexts/DriveContext';
import { useAuth } from '../contexts/AuthContext';
import * as faceapi from '@vladmandic/face-api';
import { generateTechnicalMCQ, generateQuestions } from '../data/questionBank';

// ── Piston language map ────────────────────────────────────────────────────────
const PISTON_LANGS = {
  javascript: { language: 'javascript', version: '*' },
  python: { language: 'python', version: '3.10.0' },
  java: { language: 'java', version: '15.0.2' },
  cpp: { language: 'c++', version: '*' },
  c: { language: 'c', version: '*' },
};

// ── Boilerplate starter code from Online-Compiler-main ────────────────────────
const LANGUAGE_BOILERPLATE = {
  javascript: `\nfunction processData(input){\n\t//write your code here\n}\n\nprocess.stdin.resume();\nprocess.stdin.setEncoding("ascii");\n_input = "";\nprocess.stdin.on("data", function (input) {\n\t_input += input;\n});\n\nprocess.stdin.on("end", function () {\n\tprocessData(_input);\n});`,
  python: `'''\n# Sample code to perform I/O:\n\ntry:\n\tname = input()\t\t# Reading input from STDIN\n\tprint('Hi, %s.' % name)\t\t# Writing output to STDOUT\nexcept EOFError as e:\n\tprint(e)\n'''\n\n# Write your code here`,
  java: `\n/*\n*uncomment this if you want to read input.\n//imports for BufferedReader\nimport java.io.BufferedReader;\nimport java.io.InputStreamReader;\n\n//import for Scanner and other utility classes\nimport java.util.*;\n*/\n\nclass Main {\n\tpublic static void main(String args[] ) throws Exception {\n\t/* Sample code to perform I/O:\n\t* Use either of these methods for input\n\t\t//BufferedReader\n\tBufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n\tString name = br.readLine();\t\t// Reading input from STDIN\n\tSystem.out.println("Hi, " + name +".");\t// Writing output to STDOUT\n\n\t//Scanner\n\tScanner s = new Scanner(System.in);\n\tString name = s.nextLine();\t\t// Reading input from STDIN\n\tSystem.out.println("Hi," + name + ".");\t// Writing output to STDOUT\n\n\t*/\n\t\n\t// Write your code here\n\t\n\t}\n}`,
  cpp: `\n// Sample code to perform I/O:\n\n#include <iostream>\n\nusing namespace std;\n\nint main() {\n\tint num;\n\tcin >> num;\t\t\t// Reading input from STDIN\n\tcout << "Input number is " << num << endl;\t// Writing output to STDOUT\n}\n\n\n// Write your code here`,
  c: `\n// Sample code to perform I/O:\n\n#include <stdio.h>\n\nint main() {\n\tint num;\n\tscanf("%d",&num);\t\t\t// Reading input from STDIN\n\tprintf("Input number is %d",num);\t// Writing output to STDOUT\n\treturn 0;\n}\n\n\n// Write your code here`
};

// ── Execute a single testcase via local compiler ────────────────────────────────
async function runSingle(code, language, stdin) {
  const res = await fetch('/api/compile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      language: language,
      code: code,
      stdin: stdin || '',
    }),
  });
  return res.json();
}

// ── Determine error type from Piston response ──────────────────────────────────
function classifyResult(data) {
  if (data.compile && data.compile.code !== 0) {
    return { type: 'CompilationError', message: data.compile.stderr || data.compile.output };
  }
  if (data.run) {
    if (data.run.signal === 'SIGKILL' || (data.run.wall_time && data.run.wall_time > 5000)) {
      return { type: 'TimeLimitExceeded', message: 'Time Limit Exceeded' };
    }
    if (data.run.memory && data.run.memory > 256 * 1024) {
      return { type: 'MemoryLimitExceeded', message: 'Memory Limit Exceeded' };
    }
    if (data.run.code !== 0 && (data.run.stderr || data.run.signal)) {
      return { type: 'RuntimeError', message: data.run.stderr || data.run.output };
    }
    return { type: 'OK', output: (data.run.stdout || data.run.output || '').trim() };
  }
  return { type: 'RuntimeError', message: 'Unknown error' };
}

// ── Persist Key builders ───────────────────────────────────────────────────────
const key = (candidateId, driveId, roundId, suffix) => `coding_${candidateId}_${driveId}_${roundId}_${suffix}`;

export default function CandidateCodingEnv() {
  const navigate = useNavigate();
  const { user } = useAuth();

  // ── Session ────────────────────────────────────────────────────────────────
  const session = JSON.parse(localStorage.getItem('active_candidate_session') || '{}');
  const driveId = session.driveId || 'drv-001';
  const candidateId = session.id || 'CAND-0000';

  const { submitRound, roundSchedules, isCandidateEligible, hasCandidateSubmittedRound, updateCandidateStatus } = useDrives();

  // ── Determine active schedule ──────────────────────────────────────────────
  let activeSchedule = null;
  const driveSchedules = roundSchedules[driveId];
  if (driveSchedules) {
    const ids = Object.keys(driveSchedules).sort((a, b) => Number(a) - Number(b));
    for (const id of ids) {
      if (isCandidateEligible(user?.email, driveId, id)) {
        if (!hasCandidateSubmittedRound(user?.email, driveId, id)) {
          activeSchedule = driveSchedules[id];
          break;
        }
      }
    }
  }

  const roundId = activeSchedule?.roundId || '1';

  // Round 3/4/5 are MCQ-based technical/interview rounds
  const ROUND_TYPE_MAP = { '1': 'aptitude', '2': 'coding', '3': 'technical_ai', '4': 'interview', '5': 'interview' };
  const roundMetaType = ROUND_TYPE_MAP[String(roundId)] || 'aptitude';
  const isTechnicalAI = roundMetaType === 'technical_ai';
  const isMCQRound = ['3', '4', '5'].includes(String(roundId));

  // Load questions — with live fallback if stored schedule has empty questions (e.g. saved before bug fix)
  const storedQuestions = activeSchedule?.questions || [];
  const questions = (() => {
    if (storedQuestions.length > 0) return storedQuestions;
    if (!activeSchedule) return [];
    // Fallback: regenerate on the fly for MCQ rounds
    if (isMCQRound) {
      const count = Number(activeSchedule.totalQuestions) || Number(activeSchedule.numQuestions) || 15;
      return generateTechnicalMCQ(activeSchedule.topics || {}, count, activeSchedule.difficulty);
    }
    // Fallback: regenerate for coding rounds
    const count = Number(activeSchedule.numQuestions) || 5;
    return generateQuestions(activeSchedule.topics || {}, count, true);
  })();

  const hasCoding = !isMCQRound && questions.some(q => q.type === 'coding');
  const examType = hasCoding ? 'coding' : 'mcq';

  // Enforce the interviewer's numQuestions cap — prevents stale localStorage
  // from showing more questions than the interviewer actually configured.
  const allCodingQs = questions.filter(q => q.type === 'coding');
  const configuredCount = Number(activeSchedule?.numQuestions) || allCodingQs.length;
  const codingQs = allCodingQs.slice(0, configuredCount);


  // ── Restore persisted state ────────────────────────────────────────────────
  const getPersistedIdx = () => Number(localStorage.getItem(key(candidateId, driveId, roundId, 'idx')) || 0);
  const getPersistedLang = () => localStorage.getItem(key(candidateId, driveId, roundId, 'lang')) || 'javascript';
  const getPersistedTime = () => {
    const saved = localStorage.getItem(key(candidateId, driveId, roundId, 'timer'));
    if (saved) return Number(saved);
    return (activeSchedule?.duration || 60) * 60;
  };
  const getPersistedCode = (idx, lang) => {
    const saved = localStorage.getItem(key(candidateId, driveId, roundId, `code_${idx}_${lang}`));
    return saved || codingQs[idx]?.starterCode?.[lang] || LANGUAGE_BOILERPLATE[lang] || '// Write your solution here\n';
  };

  // ── State ──────────────────────────────────────────────────────────────────
  const [currentIdx, setCurrentIdx] = useState(getPersistedIdx);
  const [language, setLanguage] = useState(getPersistedLang);
  const [code, setCode] = useState(() => getPersistedCode(getPersistedIdx(), getPersistedLang()));
  const [codingAnswers, setCodingAnswers] = useState(() => {
    const s = localStorage.getItem(key(candidateId, driveId, roundId, 'codingAnswers'));
    return s ? JSON.parse(s) : {};
  });
  const [isSavingQ, setIsSavingQ] = useState(false);

  useEffect(() => {
    localStorage.setItem(key(candidateId, driveId, roundId, 'codingAnswers'), JSON.stringify(codingAnswers));
  }, [codingAnswers, candidateId, driveId, roundId]);

  const [mcqAnswers, setMcqAnswers] = useState(() => {
    const s = localStorage.getItem(key(candidateId, driveId, roundId, 'mcq'));
    return s ? JSON.parse(s) : {};
  });

  // NPTEL-style question status:
  // not_visited | not_answered | answered | marked_for_review | answered_marked_for_review
  const [mcqStatus, setMcqStatus] = useState(() => {
    const s = localStorage.getItem(key(candidateId, driveId, roundId, 'mcq_status'));
    return s ? JSON.parse(s) : {};
  });

  const [clearMsg, setClearMsg] = useState(false);
  const [output, setOutput] = useState(null); // stores array of testcase results or simple string
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitResult, setSubmitResult] = useState(null);
  const [timeLeft, setTimeLeft] = useState(getPersistedTime);
  const [activeTab, setActiveTab] = useState('testcases');

  // ── AI Camera State ────────────────────────────────────────────────────────
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [faceDetected, setFaceDetected] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // ── Voice / Text answer state (Rounds 3-5) ──────────────────────────────
  const [isListening, setIsListening] = useState(false);
  const [answerMode, setAnswerMode] = useState('text'); // 'voice' | 'text'
  const recognitionRef = useRef(null);

  // ── Toast Notifications State ───────────────────────────────────────────
  const [toasts, setToasts] = useState([]);
  const toastIdRef = useRef(0);

  // ── Malpractice State ──────────────────────────────────────────────────────
  const [warningCount, setWarningCount] = useState(() => Number(localStorage.getItem(key(candidateId, driveId, roundId, 'warnings'))) || 0);
  const [warningLogs, setWarningLogs] = useState(() => {
    const s = localStorage.getItem(key(candidateId, driveId, roundId, 'warningLogs'));
    return s ? JSON.parse(s) : [];
  });
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [latestWarning, setLatestWarning] = useState("");
  const [isMobilePanelOpen, setIsMobilePanelOpen] = useState(false);

  const startTime = useRef(Date.now());

  // ── Persist index / language / timer ────────────────────────────────────────
  useEffect(() => {
    localStorage.setItem(key(candidateId, driveId, roundId, 'idx'), currentIdx);
  }, [currentIdx]);

  useEffect(() => {
    localStorage.setItem(key(candidateId, driveId, roundId, 'lang'), language);
  }, [language]);

  useEffect(() => {
    localStorage.setItem(key(candidateId, driveId, roundId, 'mcq'), JSON.stringify(mcqAnswers));
  }, [mcqAnswers]);

  useEffect(() => {
    localStorage.setItem(key(candidateId, driveId, roundId, 'mcq_status'), JSON.stringify(mcqStatus));
  }, [mcqStatus]);

  useEffect(() => {
    localStorage.setItem(key(candidateId, driveId, roundId, 'warnings'), warningCount);
  }, [warningCount]);

  useEffect(() => {
    localStorage.setItem(key(candidateId, driveId, roundId, 'warningLogs'), JSON.stringify(warningLogs));
  }, [warningLogs]);

  // ── Persist code whenever it changes ────────────────────────────────────────
  useEffect(() => {
    localStorage.setItem(key(candidateId, driveId, roundId, `code_${currentIdx}_${language}`), code);
  }, [code]);

  // ── On question or language change → restore persisted code ─────────────────
  useEffect(() => {
    if (examType === 'coding') {
      setCode(getPersistedCode(currentIdx, language));
      setOutput('');
      setActiveTab('testcases');
    }
  }, [currentIdx, language]);

  // ── Auto-mark first MCQ question as visited on mount ─────────────────────────
  useEffect(() => {
    if (examType === 'mcq') {
      markVisited(currentIdx);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // ── Timer ──────────────────────────────────────────────────────────────────
  const autoSubmitRef = useRef(false);
  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft(t => {
        const next = t - 1;
        localStorage.setItem(key(candidateId, driveId, roundId, 'timer'), next);
        if (next <= 0) {
          clearInterval(interval);
          if (!autoSubmitRef.current) {
            autoSubmitRef.current = true;
            handleSubmit();
          }
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);  // run once on mount

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };
  const isWarning = timeLeft < 300;

  // ── MCQ selection (stage only — does NOT lock status to 'answered') ────────
  const selectAnswer = (qId, optionIdx) => {
    setMcqAnswers(prev => ({ ...prev, [qId]: optionIdx }));
  };

  // ── Mark current question as visited when navigating to it ──────────────────
  const markVisited = (idx) => {
    const q = questions[idx];
    if (!q) return;
    setMcqStatus(prev => {
      const cur = prev[q.id];
      if (!cur || cur === 'not_visited') {
        return { ...prev, [q.id]: 'not_answered' };
      }
      return prev;
    });
  };

  // ── Navigate with visit tracking ──────────────────────────────────────────
  const goToMcq = (idx) => {
    if (idx < 0 || idx >= questions.length) return;
    setCurrentIdx(idx);
    markVisited(idx);
  };

  // ── Save & Next: lock status as 'answered' and advance ──────────────────────
  const handleSaveAndNext = () => {
    const q = questions[currentIdx];
    if (!q) return;
    if (mcqAnswers[q.id] !== undefined) {
      setMcqStatus(prev => ({ ...prev, [q.id]: 'answered' }));
    } else {
      setMcqStatus(prev => ({ ...prev, [q.id]: 'not_answered' }));
    }
    if (currentIdx < questions.length - 1) goToMcq(currentIdx + 1);
  };

  // ── Mark for Review & Next ───────────────────────────────────────────────────
  const handleMarkForReview = () => {
    const q = questions[currentIdx];
    if (!q) return;
    const hasAnswer = mcqAnswers[q.id] !== undefined;
    setMcqStatus(prev => ({
      ...prev,
      [q.id]: hasAnswer ? 'answered_marked_for_review' : 'marked_for_review',
    }));
    if (currentIdx < questions.length - 1) goToMcq(currentIdx + 1);
  };

  // ── Clear Answer ─────────────────────────────────────────────────────────────
  const handleClearAnswer = () => {
    const q = questions[currentIdx];
    if (!q || mcqAnswers[q.id] === undefined) return;
    setMcqAnswers(prev => {
      const next = { ...prev };
      delete next[q.id];
      return next;
    });
    setMcqStatus(prev => ({
      ...prev,
      [q.id]: prev[q.id] === 'answered_marked_for_review' ? 'marked_for_review' : 'not_answered',
    }));
    setClearMsg(true);
    setTimeout(() => setClearMsg(false), 2000);
  };

  // ── Current coding question ────────────────────────────────────────────────
  const currentCodingQ = codingQs[currentIdx] || codingQs[0];

  // ── RUN: visible testcases only ────────────────────────────────────────────
  const handleRun = useCallback(async () => {
    if (isRunning) return;
    setIsRunning(true);
    setActiveTab('result');
    setOutput([{ status: 'Running...' }]);

    const visibleTcs = currentCodingQ?.visibleTestcases || [];

    // Fallback: no testcases — just run free
    if (visibleTcs.length === 0) {
      try {
        const data = await runSingle(code, language, '');
        const res = classifyResult(data);
        setOutput([{
          isFallback: true,
          status: res.type === 'OK' ? 'Finished' : 'Error',
          type: res.type,
          actual: res.type === 'OK' ? (res.output || '(no output)') : res.message
        }]);
      } catch {
        setOutput([{ isFallback: true, status: 'Error', type: 'NetworkError', actual: '⚠ Could not connect to compiler.' }]);
      }
      setIsRunning(false);
      return;
    }

    const results = [];
    let passed = 0;

    for (let i = 0; i < visibleTcs.length; i++) {
      const tc = visibleTcs[i];
      try {
        const data = await runSingle(code, language, tc.input);
        const res = classifyResult(data);

        if (res.type !== 'OK') {
          results.push({
            tcIdx: i,
            input: tc.input,
            expected: tc.expected,
            actual: '',
            type: res.type,
            message: res.message,
            status: 'Error'
          });
          continue;
        }

        const got = res.output;
        const expected = tc.expected.trim();
        if (got === expected) {
          passed++;
          results.push({ tcIdx: i, input: tc.input, expected, actual: got, type: 'OK', status: 'Pass' });
        } else {
          results.push({ tcIdx: i, input: tc.input, expected, actual: got, type: 'OK', status: 'Fail' });
        }
      } catch {
        results.push({ tcIdx: i, input: tc.input, expected: tc.expected, type: 'NetworkError', message: 'Network error', status: 'Error' });
      }
    }

    setOutput(results);
    setIsRunning(false);
  }, [code, language, currentCodingQ, isRunning]);

  // ── TERMINATE: Malpractice detected ────────────────────────────────────────
  const handleMalpractice = useCallback((reason) => {
    if (isSubmitting || submitted) return;

    // Cooldown check: prevent multiple triggers within 2 seconds
    const now = Date.now();
    const lastLog = warningLogs.length > 0 ? warningLogs[warningLogs.length - 1] : null;
    if (lastLog && (now - new Date(lastLog.time).getTime()) < 2000) {
      return;
    }

    const currentWarnings = warningCount + 1;
    const newLog = { time: new Date().toISOString(), reason: reason, count: currentWarnings };

    setWarningCount(currentWarnings);
    setWarningLogs(prev => [...prev, newLog]);
    setLatestWarning(reason);
    setShowWarningModal(true);

    if (currentWarnings >= 3) {
      if (updateCandidateStatus && candidateId && driveId) {
        updateCandidateStatus(candidateId, driveId, roundId, 'Disqualified');
      }
      submitRound(candidateId, driveId, roundId, 0, 0, "0m", {
        verdict: "Disqualified",
        reason: reason,
        warnings: currentWarnings,
        warningLogs: [...warningLogs, newLog]
      });
    }
  }, [candidateId, driveId, roundId, isSubmitting, submitted, submitRound, updateCandidateStatus, warningCount, warningLogs]);

  const handleMalpracticeRef = useRef(handleMalpractice);
  useEffect(() => {
    handleMalpracticeRef.current = handleMalpractice;
  }, [handleMalpractice]);

  // ── STRICT PROCTORING EVENT LISTENERS ──────────────────────────────────────
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        handleMalpracticeRef.current("Tab switching or browser minimize detected.");
      }
    };

    const handleCopyPaste = (e) => {
      e.preventDefault();
      handleMalpracticeRef.current("Copying, pasting, and cutting are strictly prohibited.");
    };

    const handleKeyDown = (e) => {
      const key = e.key.toLowerCase();
      if (e.key === 'PrintScreen' || e.key === 'F12' || e.key === 'Meta' || e.key === 'OS') {
        e.preventDefault();
        handleMalpracticeRef.current("Restricted key press detected.");
      }
      if ((e.ctrlKey || e.metaKey) && (key === 'c' || key === 'v' || key === 'x' || key === 'a' || key === 'p')) {
        e.preventDefault();
        handleMalpracticeRef.current("Restricted keyboard shortcut (Copy/Paste/Print/Select All) detected.");
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === 's')) {
        e.preventDefault();
        handleMalpracticeRef.current("Restricted developer tools shortcut detected.");
      }
      if (e.metaKey && e.shiftKey && key === 's') {
        e.preventDefault();
        handleMalpracticeRef.current("Screenshots are not allowed.");
      }
    };

    const handleKeyUp = (e) => {
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        handleMalpracticeRef.current("Screenshots are not allowed.");
      }
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
        handleMalpracticeRef.current("Exiting full screen mode is strictly prohibited.");
      } else {
        setIsFullscreen(true);
      }
    };

    const handleContextMenu = (e) => {
      e.preventDefault();
      handleMalpracticeRef.current("Right-click context menu is not allowed.");
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('copy', handleCopyPaste);
    document.addEventListener('paste', handleCopyPaste);
    document.addEventListener('cut', handleCopyPaste);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('contextmenu', handleContextMenu);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('copy', handleCopyPaste);
      document.removeEventListener('paste', handleCopyPaste);
      document.removeEventListener('cut', handleCopyPaste);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keyup', handleKeyUp);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('contextmenu', handleContextMenu);
    };
  }, []);

  // ── AI PROCTORING (Rounds 3-5) ─────────────────────────────────────────────
  useEffect(() => {
    const isProctoredRound = ['3', '4', '5'].includes(String(roundId));
    if (!isProctoredRound) return;

    let stream = null;
    let faceCheckInterval = null;
    let noFaceTimer = null;

    const initCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraActive(true);

        // Load face-api models
        await faceapi.nets.tinyFaceDetector.loadFromUri('/models');
        console.log("Face API models loaded successfully");

        faceCheckInterval = setInterval(async () => {
          if (!videoRef.current) return;
          const video = videoRef.current;

          if (video.paused || video.ended) return;

          try {
            const detections = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions());

            if (detections.length === 0) {
              setFaceDetected(false);
              if (!noFaceTimer) {
                noFaceTimer = setTimeout(() => {
                  handleMalpracticeRef.current("AI Proctoring: Face not detected. Please look at the screen.");
                  noFaceTimer = null;
                }, 2000); // 2 second grace period
              }
            } else if (detections.length > 1) {
              setFaceDetected(false);
              handleMalpracticeRef.current("AI Proctoring: Multiple faces detected. You must be alone.");
            } else {
              setFaceDetected(true);
              if (noFaceTimer) {
                clearTimeout(noFaceTimer);
                noFaceTimer = null;
              }

              // Eye tracking / Head rotation heuristic using bounding box position
              const detection = detections[0];
              const box = detection.box;
              const videoWidth = video.videoWidth;
              const videoHeight = video.videoHeight;

              if (videoWidth > 0 && videoHeight > 0) {
                const centerX = box.x + box.width / 2;
                const centerY = box.y + box.height / 2;

                // If the center of the face is too far to the edges, they are looking away
                const marginX = videoWidth * 0.15;
                const marginY = videoHeight * 0.15;

                if (centerX < marginX || centerX > videoWidth - marginX || centerY < marginY || centerY > videoHeight - marginY) {
                  handleMalpracticeRef.current("AI Proctoring: Face turned away from screen.");
                }
              }
            }
          } catch (e) {
            console.error("Face detection error:", e);
          }
        }, 1000);

      } catch (err) {
        console.error("Camera permission denied:", err);
        handleMalpracticeRef.current("Camera permission denied. Camera feed is mandatory for this round.");
      }
    };

    initCamera();

    const handleMouseLeave = (e) => {
      if (e.clientY <= 0 || e.clientX <= 0 || e.clientX >= window.innerWidth || e.clientY >= window.innerHeight) {
        setFaceDetected(false);
        handleMalpracticeRef.current("AI Proctoring: Eye/Face movement detected away from the screen.");
      }
    };

    const handleMouseEnter = () => setFaceDetected(true);

    document.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('mouseenter', handleMouseEnter);

    return () => {
      if (stream) {
        stream.getTracks().forEach(t => t.stop());
      }
      if (faceCheckInterval) clearInterval(faceCheckInterval);
      if (noFaceTimer) clearTimeout(noFaceTimer);
      document.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('mouseenter', handleMouseEnter);
    };
  }, [roundId]);

  // ── SUBMIT: all hidden + visible testcases ─────────────────────────────────
  const handleSaveQuestion = async () => {
    if (isSavingQ || submitted) return;
    setIsSavingQ(true);

    const hiddenTcs = currentCodingQ?.hiddenTestcases || [];
    const visibleTcs = currentCodingQ?.visibleTestcases || [];
    const allTcs = [...visibleTcs, ...hiddenTcs];

    let passedCount = 0;
    let failedCount = 0;
    let totalRuntime = 0;
    let firstError = null;
    const questionResults = [];

    for (let i = 0; i < allTcs.length; i++) {
      const tc = allTcs[i];
      try {
        const t0 = Date.now();
        const data = await runSingle(code, language, tc.input);
        const rt = Date.now() - t0;
        totalRuntime += rt;
        const res = classifyResult(data);

        if (res.type !== 'OK') {
          failedCount++;
          if (!firstError) firstError = res.type;
          questionResults.push({ input: tc.input, expected: tc.expected, actual: '', status: res.type });
        } else {
          const got = res.output;
          if (got === tc.expected.trim()) {
            passedCount++;
            questionResults.push({ input: tc.input, expected: tc.expected, actual: got, status: 'Pass' });
          } else {
            failedCount++;
            questionResults.push({ input: tc.input, expected: tc.expected, actual: got, status: 'Fail' });
          }
        }
      } catch {
        questionResults.push({ tcIdx: i, input: tc.input, expected: tc.expected, type: 'NetworkError', message: 'Network error', status: 'Error' });
      }
    }

    const total = allTcs.length;
    const passPercentage = total > 0 ? Math.round((passedCount / total) * 100) : 0;
    const isAccepted = passedCount === total;
    let verdict = isAccepted ? 'Accepted' : (firstError || 'Wrong Answer');
    if (total === 0) verdict = 'No Testcases';

    setCodingAnswers(prev => ({
      ...prev,
      [currentIdx]: {
        code,
        language,
        output: questionResults,
        metrics: {
          passedCount,
          totalTestcases: total,
          passPercentage,
          runtime: total > 0 ? Math.round(totalRuntime / total) + 'ms' : '0ms',
          verdict
        }
      }
    }));

    setOutput(questionResults);
    setActiveTab('result');

    const newToastId = ++toastIdRef.current;
    setToasts(prev => [...prev, {
      id: newToastId,
      type: 'success',
      title: 'Problem ' + (currentIdx + 1) + ' Saved',
      message: 'Score: ' + passPercentage + '%. Progress secured.',
      timestamp: Date.now()
    }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== newToastId)), 4000);

    setIsSavingQ(false);
  };

  const handleSubmit = useCallback(async () => {
    if (isSubmitting || submitted) return;
    setIsSubmitting(true);

    let timeTaken = `${Math.floor((Date.now() - startTime.current) / 60000)}m`;

    if (examType === 'mcq') {
      const mcqQs = questions.filter(q => q.type === 'mcq');
      const correct = mcqQs.filter(q => mcqAnswers[q.id] === q.answer).length;
      let score = mcqQs.length > 0 ? Math.round((correct / mcqQs.length) * 100) : 0;
      
      const answeredCount = mcqQs.filter(q => mcqAnswers[q.id] !== undefined).length;
      const wrongCount = answeredCount - correct;
      const unansweredCount = mcqQs.length - answeredCount;
      
      const metrics = {
        isAptitude: true,
        totalQuestions: mcqQs.length,
        answeredQuestions: answeredCount,
        correctAnswers: correct,
        wrongAnswers: wrongCount,
        unansweredQuestions: unansweredCount,
        mcqAnswers: mcqAnswers,
        warningCount: warningCount,
        warningLogs: warningLogs,
        startedAt: new Date(startTime.current).toISOString(),
        submittedAt: new Date().toISOString(),
        autoSubmitted: autoSubmitRef.current
      };

      submitRound(candidateId, driveId, roundId, score, Math.round(score * 0.95), timeTaken, metrics);
      setSubmitted(true);
      setIsSubmitting(false);
      setTimeout(() => navigate('/candidate/home'), 3000);
      return;
    }

    // Aggregation logic
    const questionsData = [];
    let combinedScore = 0;
    let combinedMaxScore = 0;

    // Auto-inject current active question if not saved yet
    const currentAnsState = codingAnswers[currentIdx];

    for (let i = 0; i < codingQs.length; i++) {
      const qData = (i === currentIdx && !currentAnsState?.metrics) ? { code, language } : (codingAnswers[i] || {});
      const qMetrics = qData.metrics || { passPercentage: 0, passedCount: 0, totalTestcases: 0, runtime: '0ms', verdict: 'Not Attempted' };

      combinedScore += qMetrics.passPercentage;
      combinedMaxScore += 100;

      questionsData.push({
        questionId: codingQs[i].id,
        title: codingQs[i].title,
        code: qData.code || '',
        language: qData.language || 'javascript',
        verdict: qMetrics.verdict,
        passedCount: qMetrics.passedCount,
        totalTestcases: qMetrics.totalTestcases,
        passPercentage: qMetrics.passPercentage,
        runtime: qMetrics.runtime,
        results: qData.output || []
      });
    }

    const finalScore = combinedMaxScore > 0 ? Math.round((combinedScore / combinedMaxScore) * 100) : 0;
    const finalCutoff = Math.round(finalScore * 0.95);

    submitRound(candidateId, driveId, roundId, finalScore, finalCutoff, timeTaken, {
      verdict: finalScore === 100 ? "Accepted" : (finalScore > 0 ? "Partial Accepted" : "Failed"),
      questionsData: questionsData
    });

    setSubmitResult({
      verdict: finalScore === 100 ? "Accepted" : (finalScore > 0 ? "Partial Accepted" : "Failed"),
      passedCount: questionsData.reduce((acc, q) => acc + q.passedCount, 0),
      totalTestcases: questionsData.reduce((acc, q) => acc + q.totalTestcases, 0),
      passPercentage: finalScore,
      runtime: "Aggregated",
      languageUsed: "Multiple"
    });

    setSubmitted(true);
    setIsSubmitting(false);
  }, [isSubmitting, submitted, examType, codingAnswers, codingQs, candidateId, driveId, roundId, submitRound, currentIdx, code, language, navigate, questions, mcqAnswers]);

  // ── Navigation helpers ─────────────────────────────────────────────────────
  const goToQuestion = (idx) => {
      if (idx < 0 || idx >= codingQs.length) return;
      // auto-save current
      setCodingAnswers(prev => ({
        ...prev,
        [currentIdx]: { ...(prev[currentIdx] || {}), code, language, output }
      }));
      setCurrentIdx(idx);
      
      // load new
      setCodingAnswers(prev => {
        const saved = prev[idx];
        if (saved) {
          setCode(saved.code || '');
          if (saved.language) setLanguage(saved.language);
          setOutput(saved.output || null);
        } else {
          setCode('');
          setOutput(null);
        }
        return prev;
      });
    };

  const WarningModalOverlay = showWarningModal && (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 backdrop-blur-sm px-4">
      <div className="bg-[#0f172a] border border-red-500/30 rounded-2xl p-8 max-w-md w-full shadow-2xl text-center shadow-red-500/10">
        <AlertTriangle className="w-16 h-16 text-red-500 mx-auto mb-6" />
        <h2 className="text-2xl font-bold text-white mb-2">
          {warningCount >= 3 ? "Assessment Terminated (3 / 3)" : `Security Warning (${warningCount} / 3)`}
        </h2>
        <div className="text-slate-300 mb-6 space-y-2 text-sm">
          {warningCount >= 3 ? (
            <>
              <p>Maximum security violations reached.</p>
              <p>Assessment has been terminated.</p>
              <p>Your assessment session has been locked.</p>
            </>
          ) : warningCount === 2 ? (
            <>
              <p>Repeated unusual activity detected.</p>
              <p>Please remain focused.</p>
              <p>One more violation will terminate assessment.</p>
            </>
          ) : (
            <>
              <p>Unusual activity detected.</p>
              <p>Please remain focused on assessment.</p>
              <p>Further violations may terminate assessment.</p>
            </>
          )}
          <div className="mt-4 p-3 bg-red-500/10 rounded border border-red-500/20 text-red-400 font-mono text-xs text-left">
            <strong>Violation:</strong> {latestWarning}
          </div>
        </div>
        <div className="flex flex-col gap-3">
          {warningCount >= 3 ? (
            <button
              onClick={() => {
                setShowWarningModal(false);
                navigate('/candidate/home');
              }}
              className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold transition-all"
            >
              Return Dashboard
            </button>
          ) : (
            <>
              <div className="text-xs text-red-400 font-bold mb-1">Remaining chances: {3 - warningCount}</div>
              <button
                onClick={() => {
                  setShowWarningModal(false);
                  if (!document.fullscreenElement) {
                    document.documentElement.requestFullscreen().catch(() => {});
                  }
                }}
                className="w-full py-3 rounded-xl bg-[#3b82f6] hover:bg-[#2563eb] text-white font-bold transition-all"
              >
                Continue Assessment
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  // ── Submitting screen ──────────────────────────────────────────────────────
  if (isSubmitting) {
    return (
      <div className="min-h-screen bg-[#0b1121] flex items-center justify-center font-sans">
        <div className="text-center">
          <Loader2 className="w-16 h-16 text-blue-400 mx-auto mb-6 animate-spin" />
          <h1 className="text-2xl font-bold text-white mb-2">Evaluating Your Solution...</h1>
          <p className="text-slate-400">Running hidden test cases. Please wait.</p>
        </div>
      </div>
    );
  }

  // ── Submitted screen ───────────────────────────────────────────────────────
  if (submitted && submitResult) {
    const { verdict, passedCount, totalTestcases, passPercentage, runtime, languageUsed } = submitResult;
    const isAccepted = verdict === 'Accepted';
    const iconColor = isAccepted ? 'text-green-400' : passedCount > 0 ? 'text-yellow-400' : 'text-red-400';
    return (
      <div className="min-h-screen bg-[#0b1121] flex items-center justify-center font-sans p-6">
        <div className="bg-[#0f172a] border border-white/10 rounded-2xl p-8 max-w-md w-full text-center shadow-2xl">
          <ShieldCheck className={`w-16 h-16 ${iconColor} mx-auto mb-4`} />
          <h1 className="text-2xl font-bold text-white mb-1">Round Submitted</h1>
          <p className={`text-lg font-semibold mb-6 ${iconColor}`}>{verdict}</p>
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="bg-white/5 rounded-xl p-3">
              <div className="text-2xl font-bold text-white">{passedCount}/{totalTestcases}</div>
              <div className="text-[11px] text-slate-400 mt-1">Test Cases</div>
            </div>
            <div className="bg-white/5 rounded-xl p-3">
              <div className="text-2xl font-bold text-white">{passPercentage}%</div>
              <div className="text-[11px] text-slate-400 mt-1">Score</div>
            </div>
            <div className="bg-white/5 rounded-xl p-3">
              <div className="text-2xl font-bold text-white">{runtime}</div>
              <div className="text-[11px] text-slate-400 mt-1">Avg Runtime</div>
            </div>
          </div>
          <div className="text-xs text-slate-500 bg-white/5 rounded-lg p-3 mb-4 text-left">
            <span className="font-semibold text-slate-400">Language:</span> {languageUsed}
          </div>
          <p className="text-slate-500 text-sm">Redirecting to home in 6 seconds...</p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#0b1121] flex items-center justify-center font-sans">
        <div className="text-center">
          <CheckCircle2 className="w-20 h-20 text-green-400 mx-auto mb-4" />
          <h1 className="text-3xl font-bold text-white mb-2">Exam Submitted!</h1>
          <p className="text-slate-400">Your responses have been recorded. Redirecting...</p>
        </div>
      </div>
    );
  }
  // ── TOAST NOTIFICATIONS (top-right corner) ──────────────────────────────
  const ToastNotifications = (
    <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-2xl backdrop-blur-md animate-in slide-in-from-right duration-300 ${toast.type === 'error'
              ? 'bg-red-950/90 border-red-500/40 text-red-200'
              : 'bg-yellow-950/90 border-yellow-500/40 text-yellow-200'
            }`}
        >
          <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${toast.type === 'error' ? 'text-red-400' : 'text-yellow-400'
            }`} />
          <div className="flex-1 min-w-0">
            <div className="font-bold text-sm">{toast.title}</div>
            <div className="text-xs mt-0.5 opacity-80 truncate">{toast.message}</div>
          </div>
          <button
            onClick={() => setToasts(prev => prev.filter(t => t.id !== toast.id))}
            className="shrink-0 p-1 rounded hover:bg-white/10 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );

  // ── CAMERA PIP with face detection status ──────────────────────────────
  const CameraPIP = ['3', '4', '5'].includes(String(roundId)) && (
    <div className={`fixed bottom-6 right-6 z-[9999] bg-black rounded-xl shadow-2xl overflow-hidden w-64 h-48 border-4 transition-colors duration-300 ${faceDetected ? 'border-green-500/80 shadow-green-500/20' : 'border-red-500/80 shadow-red-500/40'
      }`}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-cover transform scale-x-[-1]"
      />
      <canvas ref={canvasRef} className="hidden" />
      {/* Face detection status badge */}
      <div className={`absolute top-2 left-2 text-[10px] font-bold px-2 py-1 rounded-md flex items-center gap-1.5 ${faceDetected
          ? 'bg-green-500/20 text-green-400 border border-green-500/30'
          : 'bg-red-500/20 text-red-400 border border-red-500/30 animate-pulse'
        }`}>
        <span className={`w-2 h-2 rounded-full animate-pulse ${faceDetected ? 'bg-green-500' : 'bg-red-500'}`}></span>
        {faceDetected ? 'Face Detected' : 'No Face / Looking Away'}
      </div>
      {/* AI Proctor label */}
      <div className="absolute bottom-2 right-2 bg-black/70 text-white text-[9px] font-semibold px-2 py-0.5 rounded flex items-center gap-1">
        <ShieldCheck className="w-3 h-3" /> AI Proctor
      </div>
      {/* Status bar at bottom */}
      <div className={`absolute bottom-0 left-0 right-0 h-1.5 ${faceDetected ? 'bg-green-500' : 'bg-red-500 animate-pulse'}`} />
    </div>
  );

  // ── No questions fallback ──────────────────────────────────────────────────
  if (questions.length === 0) {
    return (
      <div className="min-h-screen bg-[#0b1121] flex items-center justify-center font-sans text-center p-8">
        <div>
          <AlertTriangle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-white mb-2">No Questions Available</h2>
          <p className="text-slate-400 mb-6">The interviewer hasn't generated questions yet. Please wait.</p>
          <button onClick={() => navigate('/candidate/home')} className="text-[#3b82f6] hover:underline text-sm">← Back to Home</button>
        </div>
      </div>
    );
  }

  // ── MCQ Exam (NPTEL-style) ─────────────────────────────────────────────────
  if (examType === 'mcq') {
    const currentQ = questions[currentIdx];
    const stagedAnswer = mcqAnswers[currentQ?.id];

    // Status-based counts
    const answeredCount = questions.filter(q => mcqStatus[q.id] === 'answered' || mcqStatus[q.id] === 'answered_marked_for_review').length;
    const markedCount = questions.filter(q => mcqStatus[q.id] === 'marked_for_review' || mcqStatus[q.id] === 'answered_marked_for_review').length;
    const notAnswered = questions.filter(q => mcqStatus[q.id] === 'not_answered').length;
    const notVisited = questions.filter(q => !mcqStatus[q.id] || mcqStatus[q.id] === 'not_visited').length;
    const progress = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

    // Color map for question status badges
    const statusStyle = (q, idx) => {
      if (idx === currentIdx) return 'bg-[#3b82f6] text-white ring-2 ring-[#3b82f6]/50 ring-offset-1 ring-offset-[#0f172a]';
      const s = mcqStatus[q.id];
      if (s === 'answered') return 'bg-green-600 text-white';
      if (s === 'answered_marked_for_review') return 'bg-purple-600 text-white ring-2 ring-green-400/60 ring-offset-1 ring-offset-[#0f172a]';
      if (s === 'marked_for_review') return 'bg-purple-600 text-white';
      if (s === 'not_answered') return 'bg-red-600/80 text-white';
      return 'bg-white/10 text-slate-400 hover:bg-white/20'; // not_visited
    };

    // Label for current question's status badge
    const currentStatusLabel = () => {
      const s = mcqStatus[currentQ?.id];
      if (s === 'answered') return { label: 'Answered', color: 'text-green-400' };
      if (s === 'answered_marked_for_review') return { label: 'Answered & Marked for Review', color: 'text-purple-400' };
      if (s === 'marked_for_review') return { label: 'Marked for Review', color: 'text-purple-400' };
      if (s === 'not_answered') return { label: 'Not Answered', color: 'text-red-400' };
      return { label: 'Not Visited', color: 'text-slate-500' };
    };
    const statusInfo = currentStatusLabel();

    return (
      <div className="min-h-screen bg-[#0b1121] font-sans flex flex-col relative">
        {WarningModalOverlay}
        {!isFullscreen && ['3', '4', '5'].includes(String(roundId)) && (
          <div className="fixed inset-0 z-[99999] bg-[#0b1121]/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
            <AlertTriangle className="w-20 h-20 text-red-500 mb-6 animate-pulse" />
            <h1 className="text-3xl font-black text-white mb-4">Fullscreen Required</h1>
            <p className="text-slate-300 max-w-lg mb-8">
              This is an AI-proctored technical interview round. You must remain in fullscreen mode at all times. Exiting fullscreen will trigger a violation warning.
            </p>
            <button
              onClick={async () => {
                try {
                  const elem = document.documentElement;
                  if (elem.requestFullscreen) {
                    await elem.requestFullscreen();
                  } else if (elem.webkitRequestFullscreen) {
                    await elem.webkitRequestFullscreen();
                  } else if (elem.msRequestFullscreen) {
                    await elem.msRequestFullscreen();
                  }
                  setIsFullscreen(true);
                } catch (err) {
                  console.error("Fullscreen error:", err);
                  setIsFullscreen(true); // Fallback to let them continue
                }
              }}
              className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 px-8 rounded-xl shadow-2xl transition-all flex items-center gap-2"
            >
              <Play className="w-5 h-5" /> Enter Fullscreen to Continue
            </button>
          </div>
        )}
        {ToastNotifications}
        {CameraPIP}

        {/* ── Top Bar ── */}
        <header className="flex items-center justify-between px-6 py-3 bg-[#0f172a] border-b border-white/5 shrink-0">
          <div>
            <div className="text-white font-bold text-sm">Round {roundId}: {activeSchedule?.roundName || 'MCQ Exam'}</div>
            <div className="text-slate-500 text-xs mt-0.5">Q{currentIdx + 1} of {questions.length}</div>
          </div>
          <div className={`flex items-center gap-2 font-mono font-bold text-base px-4 py-1.5 rounded-lg border transition-all ${isWarning
              ? 'bg-red-500/20 text-red-400 border-red-500/30 animate-pulse'
              : 'bg-white/5 text-white border-white/10'
            }`}>
            <Clock className="w-4 h-4" /> {formatTime(timeLeft)}
          </div>
          <div className="flex items-center gap-3 text-xs">
            {warningCount > 0 && <span className="text-yellow-400 font-bold bg-yellow-500/10 px-2 py-1 rounded hidden sm:inline">Warnings: {warningCount} / 3</span>}
            <span className="text-green-400 font-semibold hidden sm:inline">{answeredCount} Answered</span>
            <span className="text-slate-500 hidden sm:inline">|</span>
            <span className="text-red-400 font-semibold hidden sm:inline">{notAnswered} Not Answered</span>
            <button
              onClick={() => setIsMobilePanelOpen(!isMobilePanelOpen)}
              className="md:hidden flex items-center justify-center p-1.5 rounded-lg bg-white/5 text-white hover:bg-white/10"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* ── Body: Question + Right Panel ── */}
        <div className="flex flex-1 overflow-hidden">

          {/* ── Question Area ── */}
          <div className="flex-1 flex flex-col overflow-y-auto">

            {/* Progress bar */}
            <div className="h-1 bg-white/5 shrink-0">
              <div
                className="h-1 bg-gradient-to-r from-[#3b82f6] to-[#22c55e] transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>

            <div className="flex-1 p-6 lg:p-8">

              {/* Question card */}
              <div className="bg-[#131e30] border border-white/8 rounded-2xl p-6 mb-5 shadow-xl">

                {/* Question header */}
                <div className="flex items-center justify-between mb-5">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-white bg-[#3b82f6] px-3 py-1.5 rounded-lg">
                      Question {currentIdx + 1}
                    </span>
                    <span className={`text-xs font-semibold ${statusInfo.color}`}>
                      {statusInfo.label}
                    </span>
                  </div>
                  {clearMsg && (
                    <span className="text-xs text-green-400 bg-green-500/10 border border-green-500/20 px-3 py-1 rounded-lg flex items-center gap-1 animate-in fade-in duration-200">
                      <CheckCircle2 className="w-3 h-3" /> Answer cleared successfully.
                    </span>
                  )}
                </div>

                {/* Question text */}
                <p className="text-white text-base font-medium leading-relaxed mb-6">{currentQ?.q}</p>

                {/* Options */}
                <div className="space-y-3">
                  {currentQ?.options?.map((opt, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        selectAnswer(currentQ.id, idx);
                        // Mark as not_answered until they save
                        setMcqStatus(prev => {
                          const cur = prev[currentQ.id];
                          // preserve mark-for-review state if already set
                          if (cur === 'marked_for_review' || cur === 'answered_marked_for_review') {
                            return { ...prev, [currentQ.id]: 'answered_marked_for_review' };
                          }
                          return prev; // keep current status, Save & Next will finalize
                        });
                      }}
                      className={`w-full text-left flex items-center gap-4 px-5 py-4 rounded-xl border text-sm font-medium transition-all duration-200 ${stagedAnswer === idx
                          ? 'bg-[#1e3a5f] border-[#3b82f6] text-white shadow-lg shadow-blue-500/10'
                          : 'bg-[#0d1829] border-white/8 text-slate-300 hover:border-[#3b82f6]/40 hover:bg-[#1a2840]'
                        }`}
                    >
                      <span className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm shrink-0 transition-colors ${stagedAnswer === idx
                          ? 'bg-[#3b82f6] text-white'
                          : 'bg-white/5 text-[#3b82f6]'
                        }`}>
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="flex-1">{opt}</span>
                    </button>
                  ))}
                </div>

                {/* ── Voice / Text Answer Input (Rounds 3-5) ── */}
                {['3', '4', '5'].includes(String(roundId)) && (
                  <div className="mt-6 bg-[#0d1829] border border-white/10 rounded-xl p-5">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Answer via Voice or Text</span>
                      <div className="flex items-center gap-1 bg-white/5 rounded-lg p-0.5">
                        <button
                          onClick={() => setAnswerMode('voice')}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${answerMode === 'voice'
                              ? 'bg-blue-600 text-white shadow-lg'
                              : 'text-slate-400 hover:text-white'
                            }`}
                        >
                          <Mic className="w-3.5 h-3.5" /> Voice
                        </button>
                        <button
                          onClick={() => setAnswerMode('text')}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${answerMode === 'text'
                              ? 'bg-blue-600 text-white shadow-lg'
                              : 'text-slate-400 hover:text-white'
                            }`}
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> Text
                        </button>
                      </div>
                    </div>

                    {answerMode === 'voice' ? (
                      <div className="flex flex-col items-center gap-3 py-4">
                        <button
                          onClick={() => {
                            if (isListening) {
                              recognitionRef.current?.stop();
                              setIsListening(false);
                            } else {
                              try {
                                const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
                                if (!SpeechRecognition) {
                                  alert('Speech recognition is not supported in this browser. Please use Chrome/Edge.');
                                  return;
                                }
                                const recognition = new SpeechRecognition();
                                recognition.continuous = true;
                                recognition.interimResults = true;
                                recognition.lang = 'en-US';

                                recognition.onresult = (event) => {
                                  let transcript = '';
                                  for (let i = 0; i < event.results.length; i++) {
                                    transcript += event.results[i][0].transcript;
                                  }
                                  // Update text input area live instead of separate read-only box
                                  setMcqAnswers(prev => ({ ...prev, [`${currentQ?.id}_text`]: transcript }));
                                };

                                recognition.onerror = (e) => {
                                  console.error("Speech error", e.error);
                                  if (e.error !== 'no-speech') {
                                    setIsListening(false);
                                  }
                                };

                                // Auto-restart if user hasn't clicked stop
                                recognition.onend = () => {
                                  if (recognitionRef.current && isListening) {
                                    try { recognition.start(); } catch (e) { }
                                  } else {
                                    setIsListening(false);
                                  }
                                };

                                recognitionRef.current = recognition;
                                recognition.start();
                                setIsListening(true);
                              } catch (err) {
                                console.error('Speech recognition error:', err);
                                setIsListening(false);
                              }
                            }
                          }}
                          className={`w-20 h-20 rounded-full flex items-center justify-center transition-all shadow-xl border-4 ${isListening
                              ? 'bg-red-500/20 border-red-500 hover:bg-red-500/30 animate-pulse shadow-red-500/30 text-red-400'
                              : 'bg-blue-600 border-blue-500 hover:bg-blue-700 shadow-blue-500/30 text-white'
                            }`}
                        >
                          {isListening ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
                        </button>
                        <span className={`text-sm font-semibold ${isListening ? 'text-red-400' : 'text-slate-500'}`}>
                          {isListening ? '🔴 Recording... Speak now' : 'Click to start speaking'}
                        </span>

                        {/* Live Transcription Box */}
                        <div className="w-full mt-4">
                          <div className="text-xs text-slate-500 mb-1 flex items-center justify-between">
                            <span>Live Transcription</span>
                            {isListening && <span className="text-red-400 animate-pulse">● Live</span>}
                          </div>
                          <textarea
                            placeholder="Type your detailed answer here..."
                            value={mcqAnswers[`${currentQ?.id}_text`] || ''}
                            onChange={(e) => setMcqAnswers(prev => ({ ...prev, [`${currentQ?.id}_text`]: e.target.value }))}
                            className="w-full bg-[#0a0f1f] border border-white/10 rounded-lg p-4 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50 resize-y min-h-[160px] font-sans shadow-inner"
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <textarea
                          placeholder="Type your answer here..."
                          value={mcqAnswers[`${currentQ?.id}_text`] || ''}
                          onChange={(e) => setMcqAnswers(prev => ({ ...prev, [`${currentQ?.id}_text`]: e.target.value }))}
                          className="w-full bg-[#131e30] border border-white/10 rounded-lg p-4 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500/50 resize-none h-28 font-sans"
                        />
                        <div className="text-xs text-slate-500 mt-1 text-right">
                          {(mcqAnswers[`${currentQ?.id}_text`] || '').length} characters
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* ── Action Buttons ── */}
              <div className="flex flex-wrap items-center gap-3">
                {/* Previous */}
                <button
                  onClick={() => { if (currentIdx > 0) goToMcq(currentIdx - 1); }}
                  disabled={currentIdx === 0}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 text-slate-300 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-sm font-medium transition-all border border-white/8"
                >
                  <ChevronLeft className="w-4 h-4" /> Previous
                </button>

                {/* Clear Answer */}
                <button
                  onClick={handleClearAnswer}
                  disabled={stagedAnswer === undefined}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 text-slate-300 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed text-sm font-medium transition-all border border-white/8"
                >
                  <Eraser className="w-4 h-4" /> Clear Answer
                </button>

                {/* Mark for Review & Next */}
                <button
                  onClick={handleMarkForReview}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 text-sm font-medium transition-all border border-purple-500/30"
                >
                  <Flag className="w-4 h-4" /> Mark for Review & Next
                </button>

                {/* Save & Next / Submit */}
                {currentIdx < questions.length - 1 ? (
                  <button
                    onClick={handleSaveAndNext}
                    className="ml-auto flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm font-bold transition-all shadow-lg shadow-blue-500/20"
                  >
                    <BookmarkCheck className="w-4 h-4" /> Save & Next
                  </button>
                ) : (
                  <button
                    onClick={handleSubmit}
                    className="ml-auto flex items-center gap-2 px-6 py-2.5 rounded-xl bg-green-600 hover:bg-green-500 text-white text-sm font-bold transition-all shadow-lg shadow-green-500/20"
                  >
                    <Send className="w-4 h-4" /> Submit Exam
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ── Mobile Overlay ── */}
          {isMobilePanelOpen && (
            <div
              className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-sm"
              onClick={() => setIsMobilePanelOpen(false)}
            />
          )}

          {/* ── Right Side: Question Status Panel ── */}
          <aside className={`w-72 bg-[#0c1627] border-l border-white/5 flex flex-col shrink-0 overflow-y-auto fixed md:static top-0 right-0 bottom-0 z-50 transform transition-transform duration-300 ease-in-out md:translate-x-0 ${isMobilePanelOpen ? 'translate-x-0 shadow-2xl' : 'translate-x-full'}`}>

            {/* Mobile Close Button */}
            <div className="md:hidden flex justify-end p-2 border-b border-white/5">
              <button
                onClick={() => setIsMobilePanelOpen(false)}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Candidate info */}
            <div className="px-4 py-3 border-b border-white/5 bg-[#0f172a]">
              <p className="text-white text-xs font-bold truncate">{user?.name}</p>
              <p className="text-slate-500 text-[10px] truncate">{user?.email}</p>
            </div>

            {/* Summary stats */}
            <div className="grid grid-cols-2 gap-2 p-3 border-b border-white/5">
              {[
                { label: 'Total', val: questions.length, color: 'text-white', bg: 'bg-white/5' },
                { label: 'Answered', val: answeredCount, color: 'text-green-400', bg: 'bg-green-500/10' },
                { label: 'Not Ans.', val: notAnswered, color: 'text-red-400', bg: 'bg-red-500/10' },
                { label: 'Marked', val: markedCount, color: 'text-purple-400', bg: 'bg-purple-500/10' },
                { label: 'Visited', val: questions.length - notVisited, color: 'text-blue-400', bg: 'bg-blue-500/10' },
                { label: 'Unvisited', val: notVisited, color: 'text-slate-400', bg: 'bg-white/5' },
              ].map(s => (
                <div key={s.label} className={`${s.bg} rounded-lg px-3 py-2 text-center`}>
                  <div className={`text-lg font-black ${s.color}`}>{s.val}</div>
                  <div className="text-[10px] text-slate-500 font-medium">{s.label}</div>
                </div>
              ))}
            </div>

            {/* Question grid */}
            <div className="p-3 border-b border-white/5 flex-1">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Question Palette</p>
              <div className="grid grid-cols-5 gap-1.5">
                {questions.map((q, idx) => (
                  <button
                    key={q.id}
                    onClick={() => goToMcq(idx)}
                    title={mcqStatus[q.id] || 'not_visited'}
                    className={`relative w-9 h-9 rounded-lg text-xs font-bold transition-all duration-150 ${statusStyle(q, idx)}`}
                  >
                    {idx + 1}
                    {/* Small diamond for answered_marked_for_review */}
                    {(mcqStatus[q.id] === 'answered_marked_for_review') && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-green-400 rounded-full border border-[#0c1627]" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Legend */}
            <div className="p-3 border-b border-white/5">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Legend</p>
              <div className="space-y-1.5">
                {[
                  { color: 'bg-white/10 border border-white/20', label: 'Not Visited' },
                  { color: 'bg-red-600/80', label: 'Not Answered' },
                  { color: 'bg-green-600', label: 'Answered' },
                  { color: 'bg-purple-600', label: 'Marked for Review' },
                  { color: 'bg-purple-600 ring-2 ring-green-400/60', label: 'Answered & Marked for Review' },
                  { color: 'bg-[#3b82f6]', label: 'Current Question' },
                ].map(l => (
                  <div key={l.label} className="flex items-center gap-2">
                    <div className={`w-5 h-5 rounded-md shrink-0 ${l.color}`} />
                    <span className="text-[10px] text-slate-400">{l.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Submit button */}
            <div className="p-3">
              <button
                onClick={handleSubmit}
                className="w-full bg-green-600 hover:bg-green-500 text-white text-sm font-bold py-3 rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-green-500/20"
              >
                <Send className="w-4 h-4" /> Submit Exam
              </button>
            </div>
          </aside>
        </div>

        {/* ── Security Status Bar ── */}
        {['3', '4', '5'].includes(String(roundId)) && (
          <div className="shrink-0 flex items-center justify-between px-5 py-2 bg-[#0a0f1f] border-t border-white/5">
            <div className="flex items-center gap-2 text-xs">
              <ShieldCheck className={`w-4 h-4 ${warningCount > 0 ? 'text-yellow-400' : 'text-green-400'}`} />
              <span className="text-slate-400 font-semibold">Security Logs:</span>
              <span className={`font-bold ${warningCount > 0 ? 'text-yellow-400' : 'text-green-400'}`}>
                {warningCount > 0 ? `${warningCount} violation${warningCount > 1 ? 's' : ''}` : 'No violations'}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${faceDetected ? 'bg-green-500' : 'bg-red-500'}`}></span>
                Camera {cameraActive ? 'Active' : 'Inactive'}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                AI Proctor Monitoring
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── CODING Exam ────────────────────────────────────────────────────────────
  return (
    <div className="h-screen bg-[#0b1121] font-sans flex flex-col overflow-hidden relative">
      {WarningModalOverlay}
      {ToastNotifications}
      {CameraPIP}
      {/* Top Bar */}
      <header className="flex items-center justify-between px-6 py-3 bg-[#0f172a] border-b border-white/5 shrink-0">
        <div className="text-white font-bold">Round {roundId}: {activeSchedule?.roundName}</div>
        <div className="flex items-center gap-3">
          {warningCount > 0 && <span className="text-yellow-400 font-bold bg-yellow-500/10 px-2 py-1 text-xs rounded">Warnings: {warningCount} / 3</span>}
          <span className="text-slate-400 text-sm">Problem {currentIdx + 1}/{codingQs.length}</span>
          <div className={`flex items-center gap-2 font-mono font-bold px-3 py-1.5 rounded-lg text-sm ${isWarning ? 'bg-red-500/20 text-red-400' : 'bg-white/5 text-white'}`}>
            <Clock className="w-4 h-4" /> {formatTime(timeLeft)}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={language}
            onChange={e => setLanguage(e.target.value)}
            className="bg-[#1a2332] border border-white/10 text-white rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-[#3b82f6]"
          >
            <option value="javascript">JavaScript</option>
            <option value="python">Python</option>
            <option value="java">Java</option>
            <option value="cpp">C++</option>
            <option value="c">C</option>
          </select>
          <button
            onClick={handleRun}
            disabled={isRunning}
            className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {isRunning ? 'Running...' : 'Run'}
          </button>
          <button
            onClick={handleSaveQuestion}
            disabled={isSavingQ}
            className="flex items-center gap-1.5 bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-400 border border-emerald-500/30 px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
          >
            {isSavingQ ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookmarkCheck className="w-4 h-4" />}
            Save Question
          </button>
          <button
            onClick={handleSubmit}
            className="flex items-center gap-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white px-4 py-1.5 rounded-lg text-sm font-bold transition-colors shadow-lg shadow-blue-500/20"
          >
            <Send className="w-4 h-4" /> Final Submit Round
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Problem Description */}
        <div className="w-96 bg-[#0f172a] border-r border-white/5 overflow-y-auto p-5 shrink-0">
          <div className="flex items-center gap-2 mb-4">
            <span className="text-[10px] font-bold px-2 py-0.5 bg-[#2563eb]/20 text-[#3b82f6] border border-[#3b82f6]/20 rounded">
              Problem {currentIdx + 1}
            </span>
            {codingQs.length > 1 && (
              <div className="flex gap-1 ml-auto">
                <button
                  onClick={() => goToQuestion(currentIdx - 1)}
                  disabled={currentIdx === 0}
                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-30"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => goToQuestion(currentIdx + 1)}
                  disabled={currentIdx === codingQs.length - 1}
                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-30"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
          <h2 className="text-white font-bold text-lg mb-3">{currentCodingQ?.title}</h2>
          <pre className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap font-sans">
            {currentCodingQ?.description}
          </pre>

          {/* Question navigation grid */}
          {codingQs.length > 1 && (
            <div className="mt-6 border-t border-white/5 pt-4">
              <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Problems</p>
              <div className="flex flex-wrap gap-1.5">
                {codingQs.map((q, idx) => {
                  const sAns = codingAnswers[idx];
                  let bgColor = 'bg-white/5 text-slate-400 hover:bg-white/10';
                  if (sAns?.metrics) {
                    if (sAns.metrics.passPercentage === 100) bgColor = 'bg-green-500/20 text-green-400 border border-green-500/30';
                    else if (sAns.metrics.passPercentage > 0) bgColor = 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30';
                    else bgColor = 'bg-red-500/20 text-red-400 border border-red-500/30';
                  }
                  if (idx === currentIdx) bgColor = 'bg-[#3b82f6] text-white shadow-lg shadow-blue-500/20';

                  return (
                    <button
                      key={q.id}
                      onClick={() => goToQuestion(idx)}
                      className={`w-8 h-8 rounded-lg text-xs font-bold transition-all ${bgColor}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Code Editor */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 relative border-b border-white/5">
            <Editor
              height="100%"
              language={language === 'cpp' ? 'cpp' : language}
              theme="vs-dark"
              value={code}
              onChange={val => setCode(val || '')}
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
                padding: { top: 16 },
                scrollBeyondLastLine: false,
                roundedSelection: false,
                smoothScrolling: true,
                cursorBlinking: 'smooth',
                quickSuggestions: true,
                suggestOnTriggerCharacters: true,
              }}
            />
          </div>

          {/* Bottom Panel (Testcases / Output) */}
          <div className="h-64 bg-[#1e1e1e] flex flex-col shrink-0 border-t border-white/5 shadow-xl">
            {/* Tabs */}
            <div className="flex items-center gap-1 bg-[#1a1a1a] px-2 pt-2">
              <button
                onClick={() => setActiveTab('testcases')}
                className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-t-lg transition-colors ${activeTab === 'testcases' ? 'bg-[#1e1e1e] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
              >
                <Code2 className="w-3.5 h-3.5" /> Testcases
              </button>
              <button
                onClick={() => setActiveTab('result')}
                className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-t-lg transition-colors ${activeTab === 'result' ? 'bg-[#1e1e1e] text-green-400' : 'text-slate-400 hover:text-slate-200'
                  }`}
              >
                <Terminal className="w-3.5 h-3.5" /> Console Output
              </button>
            </div>

            {/* Panel Content */}
            <div className="flex-1 overflow-y-auto p-4 bg-[#1e1e1e]">
              {activeTab === 'testcases' && (
                <div className="space-y-4">
                  {(currentCodingQ?.visibleTestcases || []).map((tc, i) => (
                    <div key={i} className="bg-black/20 rounded-lg p-3 border border-white/5">
                      <div className="text-xs font-bold text-slate-500 mb-2 uppercase tracking-wide">Test Case {i + 1}</div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <div className="text-[10px] text-slate-500 mb-1 uppercase">Input</div>
                          <pre className="font-mono text-xs text-slate-300 bg-black/40 p-2 rounded">{tc.input}</pre>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500 mb-1 uppercase">Expected Output</div>
                          <pre className="font-mono text-xs text-slate-300 bg-black/40 p-2 rounded">{tc.expected}</pre>
                        </div>
                      </div>
                    </div>
                  ))}
                  {(!currentCodingQ?.visibleTestcases || currentCodingQ.visibleTestcases.length === 0) && (
                    <div className="text-sm text-slate-500">No visible test cases for this problem.</div>
                  )}
                </div>
              )}

              {activeTab === 'result' && (
                <div className="h-full space-y-4">
                  {!output ? (
                    <div className="text-sm text-slate-500 font-mono">Click "Run" to execute your code.</div>
                  ) : Array.isArray(output) && output.length > 0 && output[0].status === 'Running...' ? (
                    <div className="text-sm text-[#3b82f6] font-mono flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" /> Compiling & Executing...
                    </div>
                  ) : Array.isArray(output) ? (
                    output.map((res, i) => (
                      <div key={i} className="bg-black/20 rounded-lg p-3 border border-white/5 font-mono">
                        {res.isFallback ? (
                          <>
                            <div className={res.status === 'Error' ? 'text-red-400 font-bold mb-2' : 'text-green-400 font-bold mb-2'}>
                              {res.type !== 'OK' ? res.type : 'Execution Finished'}
                            </div>
                            <div className="text-xs text-slate-500 mb-1">Output:</div>
                            <pre className="text-xs text-slate-300 bg-black/40 p-2 rounded whitespace-pre-wrap">{res.actual}</pre>
                          </>
                        ) : (
                          <>
                            <div className="flex items-center gap-2 mb-2 pb-2 border-b border-white/5">
                              <span className="text-xs font-bold text-slate-500 uppercase">Case {res.tcIdx + 1}</span>
                              {res.status === 'Pass' && <span className="text-green-400 text-xs font-bold bg-green-500/10 px-2 py-0.5 rounded">✅ Accepted</span>}
                              {res.status === 'Fail' && <span className="text-red-400 text-xs font-bold bg-red-500/10 px-2 py-0.5 rounded">❌ Wrong Answer</span>}
                              {res.status === 'Error' && <span className="text-orange-400 text-xs font-bold bg-orange-500/10 px-2 py-0.5 rounded">⚠ {res.type}</span>}
                            </div>
                            <div className="space-y-3">
                              <div>
                                <div className="text-[10px] text-slate-500 mb-1 uppercase">Input</div>
                                <pre className="text-xs text-slate-300 bg-black/40 p-2 rounded whitespace-pre-wrap">{res.input}</pre>
                              </div>
                              {res.status === 'Error' ? (
                                <div>
                                  <div className="text-[10px] text-orange-400 mb-1 uppercase">Error Details</div>
                                  <pre className="text-xs text-orange-300 bg-orange-500/10 border border-orange-500/20 p-2 rounded whitespace-pre-wrap">{res.message}</pre>
                                </div>
                              ) : (
                                <>
                                  <div>
                                    <div className="text-[10px] text-slate-500 mb-1 uppercase">Your Output (Stdout)</div>
                                    <pre className="text-xs text-slate-300 bg-black/40 p-2 rounded whitespace-pre-wrap">{res.actual || '(no output)'}</pre>
                                  </div>
                                  <div>
                                    <div className="text-[10px] text-slate-500 mb-1 uppercase">Expected Output</div>
                                    <pre className="text-xs text-slate-300 bg-black/40 p-2 rounded whitespace-pre-wrap">{res.expected}</pre>
                                  </div>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    ))
                  ) : (
                    <pre className="font-mono text-sm whitespace-pre-wrap text-slate-300">
                      {String(output)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
