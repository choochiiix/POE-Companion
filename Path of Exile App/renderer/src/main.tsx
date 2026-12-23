import { createRoot } from 'react-dom/client';
import './styles/index.css';
import { applyAppearance } from './adapters/appearance';
import './styles/workspace.css';
import './styles/icons.css';
import './styles/games.css';
import { App } from './App';

applyAppearance();
createRoot(document.getElementById('root')!).render(<App />);
