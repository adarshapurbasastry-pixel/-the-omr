import React, { useState } from 'react';
import Notebooks from './components/Notebooks';
import ActiveNotebook from './components/ActiveNotebook';
import { Notebook } from './types';

const App: React.FC = () => {
  const [activeNotebook, setActiveNotebook] = useState<Notebook | null>(null);

  return (
    <div className="h-screen w-full bg-slate-50 text-slate-900 font-sans">
      {activeNotebook ? (
        <ActiveNotebook 
          notebook={activeNotebook} 
          onBack={() => setActiveNotebook(null)}
          onUpdateNotebook={(updated) => setActiveNotebook(updated)}
        />
      ) : (
        <Notebooks onSelectNotebook={setActiveNotebook} />
      )}
    </div>
  );
};

export default App;