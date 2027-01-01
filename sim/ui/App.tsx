import { X } from 'lucide-react';
import { undo } from './actions';
import { CreateView } from './create/CreateView';
import { Home } from './Home';
import { setState, useStore } from './store';
import { WorldView } from './world/WorldView';

export function App() {
  const screen = useStore((s) => s.screen);
  const world = useStore((s) => s.world);
  const toast = useStore((s) => s.toast);
  return (
    <>
      {screen === 'world' && world ? <WorldView key={world.id} /> : screen === 'create' ? <CreateView /> : <Home />}
      <div className="toast-area" aria-live="polite">
        {toast && (
          <div key={toast.id} className={`toast ${toast.tone}`} role={toast.tone === 'bad' ? 'alert' : 'status'}>
            <span>{toast.text}</span>
            {toast.undo && <button type="button" className="btn btn-small" onClick={undo}>Rückgängig</button>}
            <button type="button" className="icon-btn" aria-label="Meldung schließen" onClick={() => setState({ toast: null })}><X size={18} /></button>
          </div>
        )}
      </div>
    </>
  );
}
