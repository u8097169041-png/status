import '@fontsource-variable/figtree';
import './tokens.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { detectAi, onAiStatus } from '../ai/index';
import { setState } from './store';

onAiStatus((ai) => setState({ ai }));
void detectAi().then((ai) => setState({ ai }), () => {});
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
