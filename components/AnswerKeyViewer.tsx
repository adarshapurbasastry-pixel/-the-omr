import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { SheetPage, QAPair } from '../types';
import { getExplanation } from '../services/gemini';
import { 
  Eye, EyeOff, CheckCircle2, ChevronLeft, Upload, 
  Loader2, Sparkles, Bot, Copy, Check, HelpCircle, 
  X, ChevronRight, FileText
} from 'lucide-react';

interface Props {
  page: SheetPage;
  onBack: () => void;
  onUploadQuestionPaper: (file: File) => void;
}

// Simple Audio Context wrapper for sound effects without external files
const playSound = (type: 'success' | 'click' | 'pop') => {
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'success') {
      // Pleasant chime
      osc.type = 'sine';
      osc.frequency.setValueAtTime(500, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1000, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } else if (type === 'click') {
      // Soft click
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(300, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } else if (type === 'pop') {
      // High pop for explanation
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    }
  } catch (e) {
    // Ignore audio errors
  }
};

const AnswerKeyViewer: React.FC<Props> = ({ page, onBack, onUploadQuestionPaper }) => {
  const initialPairs = useMemo(() => {
    if (!page.analysis) return [];
    return page.analysis.pairs.map(p => {
      const qpMatch = page.questionAnalysis?.questions.find(
        q => q.number.toLowerCase() === p.questionNumber.toLowerCase()
      );
      return {
        ...p,
        questionText: qpMatch?.text || undefined,
        isRevealed: false
      };
    });
  }, [page.analysis, page.questionAnalysis]);

  const [pairs, setPairs] = useState<QAPair[]>(initialPairs);
  const [filter, setFilter] = useState('');
  const [selectedPair, setSelectedPair] = useState<QAPair | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);

  // Check for first time user
  useEffect(() => {
    const hasSeenTutorial = localStorage.getItem('omr_tutorial_seen');
    if (!hasSeenTutorial) {
        setShowTutorial(true);
        localStorage.setItem('omr_tutorial_seen', 'true');
    }
  }, []);

  useEffect(() => {
    setPairs(prevPairs => {
      if (!page.questionAnalysis) return prevPairs;
      return prevPairs.map(p => {
        const qpMatch = page.questionAnalysis?.questions.find(
            q => q.number.toLowerCase() === p.questionNumber.toLowerCase()
        );
        return { ...p, questionText: qpMatch?.text || p.questionText };
      });
    });
  }, [page.questionAnalysis]);

  const handleReveal = (id: string) => {
    playSound('success');
    setPairs(prev => prev.map(p => p.id === id ? { ...p, isRevealed: true } : p));
    if (selectedPair?.id === id) {
        setSelectedPair(prev => prev ? { ...prev, isRevealed: true } : null);
    }
  };

  const handleHide = (id: string) => {
    playSound('click');
    setPairs(prev => prev.map(p => p.id === id ? { ...p, isRevealed: false } : p));
    if (selectedPair?.id === id) {
        setSelectedPair(prev => prev ? { ...prev, isRevealed: false } : null);
    }
  };

  const handleExplain = async (pair: QAPair) => {
    if (!pair.questionText) return;
    playSound('click');
    setExplaining(true);
    
    if (pair.explanation) {
        setExplaining(false);
        playSound('pop');
        return;
    }

    const explanation = await getExplanation(pair.questionText, pair.answer);
    playSound('pop');
    
    setPairs(prev => prev.map(p => p.id === pair.id ? { ...p, explanation } : p));
    if (selectedPair?.id === pair.id) {
        setSelectedPair(prev => prev ? { ...prev, explanation } : null);
    }
    setExplaining(false);
  };

  const handleCopyExplanation = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    playSound('success');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleHideAll = () => {
    setPairs(prev => prev.map(p => ({ ...p, isRevealed: false })));
  };

  const filteredPairs = useMemo(() => {
    if (!filter) return pairs;
    return pairs.filter(p => p.questionNumber.toLowerCase().includes(filter.toLowerCase()));
  }, [pairs, filter]);

  const handleQPUploadChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      onUploadQuestionPaper(e.target.files[0]);
    }
  };

  if (!page.analysis) {
    return <div className="p-8 text-center text-slate-500">No analysis data found.</div>;
  }

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-white border-b shadow-sm px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-2 -ml-2 hover:bg-slate-100 rounded-full text-slate-600 transition-colors">
            <ChevronLeft size={24} />
          </button>
          <div className="overflow-hidden">
            <h2 className="font-bold text-lg truncate leading-tight">{page.name}</h2>
            <div className="flex items-center gap-2 text-xs text-slate-500">
               <span>{pairs.length} Questions</span>
               {page.questionPaperStatus === 'done' && <span className="text-green-600 font-medium flex items-center gap-1">• QP Linked</span>}
            </div>
          </div>
        </div>
        <div className="flex gap-2 items-center">
           <button onClick={() => setShowTutorial(true)} className="p-2 text-slate-400 hover:text-primary transition-colors">
             <HelpCircle size={20} />
           </button>
           <button onClick={handleHideAll} className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-2 rounded-lg hover:bg-slate-200">
             Reset
           </button>
           
           {!page.questionAnalysis && page.questionPaperStatus !== 'analyzing' && (
             <label className="text-xs font-semibold text-white bg-primary px-3 py-2 rounded-lg hover:bg-primary/90 cursor-pointer flex items-center gap-1 shadow-sm">
                <Upload size={14} /> Add QP
                <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleQPUploadChange} />
             </label>
           )}
        </div>
      </div>

      {/* Grid of Questions */}
      <div className="flex-1 overflow-y-auto p-4 pt-4 pb-20 bg-slate-50">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredPairs.map((pair) => (
            <div 
              key={pair.id} 
              onClick={() => {
                playSound('click');
                setSelectedPair(pair);
              }}
              className={`
                relative flex flex-col justify-between p-4 rounded-xl shadow-sm border-2 transition-all duration-200 cursor-pointer hover:shadow-md active:scale-95
                ${pair.isRevealed ? 'bg-white border-primary/20' : 'bg-white border-transparent'}
              `}
            >
              <div className="flex justify-between items-start mb-4">
                <span className="font-black text-2xl text-slate-700">
                  {pair.questionNumber}
                </span>
                {pair.isRevealed ? (
                    <CheckCircle2 className="w-5 h-5 text-green-500" />
                ) : (
                    <div className="w-5 h-5 rounded-full border-2 border-slate-200" />
                )}
              </div>

              <div className="relative h-16 flex items-center justify-center bg-slate-50 rounded-lg overflow-hidden border border-slate-100">
                {pair.isRevealed ? (
                  <span className="text-3xl font-bold text-primary animate-in zoom-in spin-in-3 duration-300">
                    {pair.answer}
                  </span>
                ) : (
                  <div className="absolute inset-0 bg-slate-100 flex items-center justify-center">
                    <span className="text-slate-400 text-sm font-medium">Tap to Open</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* TUTORIAL MODAL */}
      {showTutorial && (
        <TutorialModal onClose={() => setShowTutorial(false)} />
      )}

      {/* FULL SCREEN MODAL */}
      {selectedPair && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-50 animate-in slide-in-from-bottom duration-300">
          
          {/* Modal Header */}
          <div className="bg-white px-4 py-4 shadow-sm border-b flex justify-between items-center shrink-0">
             <button onClick={() => setSelectedPair(null)} className="p-2 -ml-2 rounded-full hover:bg-slate-100">
                <ChevronLeft size={28} className="text-slate-700" />
             </button>
             <h2 className="text-xl font-black text-slate-800">Question {selectedPair.questionNumber}</h2>
             <div className="w-10" />
          </div>

          {/* Modal Body */}
          <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center">
             
             {/* Question Text Area */}
             <div className="w-full max-w-2xl bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mb-6 min-h-[160px] flex flex-col justify-center transition-all">
                {selectedPair.questionText ? (
                    <div className="prose prose-slate">
                        <p className="text-lg text-slate-800 leading-relaxed font-medium">
                            {selectedPair.questionText}
                        </p>
                    </div>
                ) : (
                    <div className="text-center">
                        <p className="text-slate-400 italic mb-4">Question text not available.</p>
                        {!page.questionAnalysis && (
                            <label className="inline-flex items-center gap-2 text-primary font-bold cursor-pointer hover:underline bg-indigo-50 px-4 py-2 rounded-lg animate-pulse">
                                <Upload size={16} /> Upload Question Paper (PDF/Img)
                                <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleQPUploadChange} />
                            </label>
                        )}
                        {page.questionPaperStatus === 'analyzing' && (
                             <p className="text-amber-600 flex items-center justify-center gap-2 font-medium"><Loader2 className="animate-spin" size={16}/> Extracting text from document...</p>
                        )}
                    </div>
                )}
             </div>

             {/* Action Area */}
             <div className="w-full max-w-2xl transition-all duration-300">
                {!selectedPair.isRevealed ? (
                    <button 
                        onClick={() => handleReveal(selectedPair.id)}
                        className="w-full py-6 bg-slate-900 text-white rounded-2xl shadow-xl shadow-slate-300 text-xl font-bold flex items-center justify-center gap-3 hover:bg-slate-800 active:scale-95 transition-all group"
                    >
                        Reveal Answer <Eye size={24} className="group-hover:scale-110 transition-transform"/>
                    </button>
                ) : (
                    <div className="animate-in zoom-in fade-in duration-300 space-y-4">
                        <div className="bg-green-50 border-2 border-green-100 rounded-2xl p-8 text-center relative group shadow-sm">
                            <h3 className="text-xs font-bold text-green-600 uppercase tracking-wider mb-2">Correct Answer</h3>
                            <span className="text-7xl font-black text-green-600 block animate-in slide-in-from-bottom-2 duration-500">{selectedPair.answer}</span>
                            
                            {/* Hide Button */}
                            <button 
                                onClick={() => handleHide(selectedPair.id)}
                                className="absolute top-4 right-4 p-2 text-green-300 hover:text-green-600 hover:bg-green-100 rounded-full transition-colors"
                                title="Hide Answer"
                            >
                                <EyeOff size={20} />
                            </button>
                        </div>

                        {selectedPair.questionText && (
                            <div className="flex justify-center w-full">
                                {!selectedPair.explanation ? (
                                    <button 
                                        onClick={() => handleExplain(selectedPair)}
                                        disabled={explaining}
                                        className="py-3 px-8 bg-indigo-100 text-indigo-700 rounded-full font-bold text-sm flex items-center gap-2 hover:bg-indigo-200 transition-colors disabled:opacity-50 active:scale-95"
                                    >
                                        {explaining ? <Loader2 className="animate-spin" size={16} /> : <Sparkles size={16} />}
                                        Explain with AI
                                    </button>
                                ) : (
                                    <div className="w-full bg-gradient-to-br from-indigo-50 to-white rounded-2xl border border-indigo-100 p-6 text-left animate-in slide-in-from-bottom-5 fade-in duration-500 shadow-sm relative overflow-hidden">
                                        
                                        {/* Header */}
                                        <div className="flex justify-between items-start mb-3 relative z-10">
                                            <div className="flex items-center gap-2 text-indigo-700 font-bold text-sm">
                                                <div className="p-1 bg-indigo-100 rounded-md"><Bot size={16} /></div>
                                                AI Explanation
                                            </div>
                                            <button 
                                                onClick={() => handleCopyExplanation(selectedPair.explanation!)}
                                                className="text-indigo-300 hover:text-indigo-600 transition-colors"
                                                title="Copy Explanation"
                                            >
                                                {copied ? <Check size={18} className="text-green-500"/> : <Copy size={18} />}
                                            </button>
                                        </div>

                                        <p className="text-slate-700 text-base leading-relaxed relative z-10 font-medium">
                                            {selectedPair.explanation}
                                        </p>

                                        {/* Background decoration */}
                                        <Sparkles className="absolute -bottom-4 -right-4 text-indigo-50 opacity-50" size={100} />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

// --- Tutorial Sub-Component ---

const TutorialModal = ({ onClose }: { onClose: () => void }) => {
    const [step, setStep] = useState(0);
    const steps = [
        {
            title: "Welcome to OMR Focus",
            desc: "This tool helps you check answers quickly and learn from your mistakes.",
            icon: <CheckCircle2 size={48} className="text-primary" />
        },
        {
            title: "Upload & Reveal",
            desc: "Tap any question number to reveal the correct answer in full screen mode.",
            icon: <Eye size={48} className="text-indigo-500" />
        },
        {
            title: "Link Question Paper",
            desc: "Upload your Question Paper (PDF or Image) to see the question text and get AI explanations!",
            icon: <FileText size={48} className="text-green-500" />
        }
    ];

    return (
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
                <div className="p-8 flex flex-col items-center text-center min-h-[320px]">
                    <div className="flex-1 flex flex-col items-center justify-center">
                        <div className="mb-6 p-6 bg-slate-50 rounded-full animate-bounce-slow">
                            {steps[step].icon}
                        </div>
                        <h3 className="text-2xl font-black text-slate-800 mb-2">{steps[step].title}</h3>
                        <p className="text-slate-500 leading-relaxed">{steps[step].desc}</p>
                    </div>
                </div>
                <div className="bg-slate-50 p-4 flex justify-between items-center border-t">
                    <div className="flex gap-1">
                        {steps.map((_, i) => (
                            <div key={i} className={`h-2 w-2 rounded-full transition-colors ${i === step ? 'bg-primary' : 'bg-slate-300'}`} />
                        ))}
                    </div>
                    
                    {step < steps.length - 1 ? (
                        <button 
                            onClick={() => {
                                playSound('click');
                                setStep(s => s + 1);
                            }}
                            className="flex items-center gap-1 font-bold text-primary hover:bg-white px-4 py-2 rounded-lg transition-colors"
                        >
                            Next <ChevronRight size={16} />
                        </button>
                    ) : (
                        <button 
                            onClick={() => {
                                playSound('success');
                                onClose();
                            }}
                            className="bg-primary text-white font-bold px-6 py-2 rounded-xl shadow-lg shadow-primary/30 active:scale-95 transition-transform"
                        >
                            Get Started
                        </button>
                    )}
                </div>
                <button onClick={onClose} className="absolute top-4 right-4 text-slate-300 hover:text-slate-600">
                    <X size={24} />
                </button>
            </div>
        </div>
    );
}

export default AnswerKeyViewer;