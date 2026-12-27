import { createRoot } from 'react-dom/client';
import './styles/index.css';
import { applyAppearance } from './adapters/appearance';
import './styles/workspace.css';
import './styles/icons.css';
import './styles/games.css';
import { App } from './App';
import { MarketProvider } from './features/poe2/market/MarketConnection';

applyAppearance();
const root = createRoot(document.getElementById('root')!);
if (location.hash === '#live-trade-overlay') {
  void import('./features/poe2/market/TradeOverlay').then(({ TradeOverlay }) =>
    root.render(<TradeOverlay />),
  );
} else {
  root.render(<MarketProvider><App /></MarketProvider>);
}
