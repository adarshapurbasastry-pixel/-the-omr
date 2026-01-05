import React, { useEffect, useState, useRef } from 'react';
import { Notebook, SheetPage } from '../types';
import { dbService } from '../services/db';
import { analyzeAnswerKey, analyzeQuestionPaper } from '../services/gemini';
import { Plus, Trash2, ArrowRight, Loader2, FileText, ChevronLeft, Image as ImageIcon } from 'lucide-react';
import AnswerKeyViewer from './AnswerKeyViewer';

interface Props {
  notebook: Notebook;
  onBack: () => void;
  onUpdateNotebook: (n: Notebook) => void;
}

const ActiveNotebook: React.FC<Props> = ({ notebook, onBack, onUpdateNotebook }) => {
  const [pages, setPages] = useState<SheetPage[]>([]);
  const [activePage, setActivePage] = useState<SheetPage | null>(null);
  const [loading, setLoading] = useState(false);
  
  // Refs to clear inputs after selection
  const headerInputRef = useRef<HTMLInputElement>(null);
  const emptyStateInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadPages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notebook.id]);

  const loadPages = async () => {
    setLoading(true);
    try {
      const storedPages = await dbService.getPagesForNotebook(notebook.id);
      // Create Object URLs for images to display them
      const pagesWithUrls = storedPages.map(p => ({
        ...p,
        imageUrl: p.imageBlob ? URL.createObjectURL(p.imageBlob) : undefined,
        questionPaperUrl: p.questionPaperBlob ? URL.createObjectURL(p.questionPaperBlob) : undefined
      }));
      setPages(pagesWithUrls.sort((a, b) => b.createdAt - a.createdAt));
    } catch (err) {
      console.error("Failed to load pages", err);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const file = e.target.files[0];
    
    const newPage: SheetPage = {
      id: crypto.randomUUID(),
      notebookId: notebook.id,
      createdAt: Date.now(),
      imageBlob: file,
      status: 'idle',
      analysis: null,
      name: file.name.split('.')[0] || 'Untitled Sheet',
    };

    try {
        await dbService.savePage(newPage);
        await loadPages();
        // Update notebook page count locally
        onUpdateNotebook({ ...notebook, pageCount: notebook.pageCount + 1 });
    } catch (err) {
        alert("Failed to save image. It might be too large.");
        console.error(err);
    } finally {
        if (headerInputRef.current) headerInputRef.current.value = '';
        if (emptyStateInputRef.current) emptyStateInputRef.current.value = '';
    }
  };

  const handleDeletePage = async (page: SheetPage, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Delete this sheet?")) return;
    await dbService.deletePage(page.id);
    await loadPages();
    onUpdateNotebook({ ...notebook, pageCount: Math.max(0, notebook.pageCount - 1) });
  };

  const runAnalysis = async (page: SheetPage, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!page.imageBlob) return;
    
    try {
      // 1. Update status to analyzing
      const analyzingPage = { ...page, status: 'analyzing' as const };
      await dbService.savePage(analyzingPage);
      setPages(prev => prev.map(p => p.id === page.id ? analyzingPage : p));

      // 2. Call Gemini
      const result = await analyzeAnswerKey(page.imageBlob);

      // 3. Save result
      const donePage: SheetPage = {
        ...analyzingPage,
        status: 'done',
        analysis: result
      };
      await dbService.savePage(donePage);
      setPages(prev => prev.map(p => p.id === page.id ? donePage : p));

    } catch (err) {
      console.error(err);
      const errorPage = { ...page, status: 'error' as const };
      await dbService.savePage(errorPage);
      setPages(prev => prev.map(p => p.id === page.id ? errorPage : p));
      alert("Analysis failed. Please try again. Ensure the image is clear.");
    }
  };

  // Logic to handle Question Paper upload from within the Viewer
  const handleQPUpload = async (pageId: string, file: File) => {
    const pageToUpdate = pages.find(p => p.id === pageId);
    if (!pageToUpdate) return;

    // 1. Save QP Blob & Status
    const updatedPage: SheetPage = {
      ...pageToUpdate,
      questionPaperBlob: file,
      questionPaperStatus: 'analyzing',
    };
    
    // Optimistic UI update for URL
    updatedPage.questionPaperUrl = URL.createObjectURL(file);
    
    await dbService.savePage(updatedPage);
    setPages(prev => prev.map(p => p.id === pageId ? updatedPage : p));
    
    // If viewer is open, update it
    if (activePage?.id === pageId) setActivePage(updatedPage);

    // 2. Run Analysis for QP
    try {
      const qpResult = await analyzeQuestionPaper(file);
      
      const finishedPage: SheetPage = {
        ...updatedPage,
        questionPaperStatus: 'done',
        questionAnalysis: qpResult
      };
      
      await dbService.savePage(finishedPage);
      setPages(prev => prev.map(p => p.id === pageId ? finishedPage : p));
      if (activePage?.id === pageId) setActivePage(finishedPage);

    } catch (err) {
      const errorPage: SheetPage = { ...updatedPage, questionPaperStatus: 'error' };
      await dbService.savePage(errorPage);
      setPages(prev => prev.map(p => p.id === pageId ? errorPage : p));
      if (activePage?.id === pageId) setActivePage(errorPage);
      alert("Failed to analyze question paper.");
    }
  };

  if (activePage) {
    return (
      <AnswerKeyViewer 
        page={activePage} 
        onBack={() => setActivePage(null)} 
        onUploadQuestionPaper={(file) => handleQPUpload(activePage.id, file)}
      />
    );
  }

  return (
    <div className="flex flex-col h-full bg-slate-50">
      {/* Header */}
      <div className="bg-white px-4 py-4 shadow-sm border-b sticky top-0 z-10">
        <div className="flex items-center gap-3">
            <button onClick={onBack} className="p-2 -ml-2 hover:bg-slate-100 rounded-full text-slate-600">
                <ChevronLeft size={24} />
            </button>
            <div className="flex-1">
                <h1 className="text-xl font-bold text-slate-800 leading-tight">{notebook.name}</h1>
                <p className="text-sm text-slate-500">{pages.length} Sheets</p>
            </div>
            
            <label className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl font-medium shadow-lg shadow-primary/20 cursor-pointer active:scale-95 transition-transform hover:bg-primary/90">
                <Plus size={20} />
                <span className="hidden sm:inline">Add Sheet</span>
                <span className="sm:hidden">Add</span>
                <input 
                  ref={headerInputRef}
                  type="file" 
                  accept="image/*" 
                  className="hidden" 
                  onChange={handleFileUpload} 
                />
            </label>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-4 overflow-y-auto">
        {loading && pages.length === 0 ? (
            <div className="flex justify-center p-8"><Loader2 className="animate-spin text-primary" /></div>
        ) : pages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full min-h-[300px] text-slate-400 border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50/50 p-8">
                <div className="w-20 h-20 bg-white rounded-2xl shadow-sm flex items-center justify-center mb-6 text-slate-300">
                    <ImageIcon size={40} />
                </div>
                <h3 className="text-xl font-bold text-slate-700 mb-2">No sheets yet</h3>
                <p className="text-base text-slate-500 mb-8 max-w-xs text-center">
                  Upload an image of your OMR sheet or answer key to start analyzing.
                </p>
                
                <label className="flex items-center gap-3 bg-white text-primary border-2 border-primary/10 px-8 py-4 rounded-xl font-bold shadow-xl shadow-primary/10 cursor-pointer active:scale-95 transition-all hover:border-primary/30 hover:-translate-y-1">
                    <Plus size={24} />
                    <span className="text-lg">Upload Answer Key</span>
                    <input 
                      ref={emptyStateInputRef}
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      onChange={handleFileUpload} 
                    />
                </label>
            </div>
        ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {pages.map(page => (
                    <div 
                        key={page.id}
                        className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow cursor-pointer flex gap-4 group"
                        onClick={() => {
                            if (page.status === 'done') setActivePage(page);
                            else if (page.status === 'idle') runAnalysis(page);
                        }}
                    >
                        {/* Thumbnail */}
                        <div className="w-20 h-24 bg-slate-100 rounded-lg flex-shrink-0 overflow-hidden border relative">
                            {page.imageUrl ? (
                                <img src={page.imageUrl} className="w-full h-full object-cover" alt="thumbnail" />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                    <ImageIcon className="text-slate-300" />
                                </div>
                            )}
                            {page.questionPaperStatus === 'done' && (
                              <div className="absolute bottom-1 right-1 bg-green-500 text-white p-1 rounded-full border-2 border-white" title="QP Linked">
                                <FileText size={10} />
                              </div>
                            )}
                        </div>

                        {/* Info */}
                        <div className="flex-1 flex flex-col justify-between min-w-0">
                            <div>
                                <h3 className="font-semibold text-slate-800 truncate">{page.name}</h3>
                                <p className="text-xs text-slate-500 mt-1">
                                    {new Date(page.createdAt).toLocaleDateString()}
                                </p>
                            </div>

                            <div className="mt-3">
                                {page.status === 'idle' && (
                                    <button 
                                        className="w-full text-sm bg-indigo-50 text-indigo-600 py-1.5 rounded-md font-medium hover:bg-indigo-100 flex items-center justify-center gap-1"
                                        onClick={(e) => runAnalysis(page, e)}
                                    >
                                        Analyze <ArrowRight size={14} />
                                    </button>
                                )}
                                {page.status === 'analyzing' && (
                                    <div className="w-full text-sm bg-slate-100 text-slate-500 py-1.5 rounded-md font-medium flex items-center justify-center gap-2">
                                        <Loader2 size={14} className="animate-spin" /> Analyzing...
                                    </div>
                                )}
                                {page.status === 'done' && (
                                    <div className="flex gap-2">
                                        <div className="flex-1 text-sm bg-green-50 text-green-700 py-1.5 rounded-md font-medium flex items-center justify-center gap-1">
                                            <FileText size={14} /> Ready
                                        </div>
                                        <button
                                            className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-md transition-colors"
                                            onClick={(e) => handleDeletePage(page, e)}
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                )}
                                {page.status === 'error' && (
                                    <button 
                                        className="w-full text-sm bg-red-50 text-red-600 py-1.5 rounded-md font-medium hover:bg-red-100"
                                        onClick={(e) => runAnalysis(page, e)}
                                    >
                                        Retry
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        )}
      </div>
    </div>
  );
};

export default ActiveNotebook;