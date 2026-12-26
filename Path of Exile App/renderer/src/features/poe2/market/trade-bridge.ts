import { useEffect } from 'react';

export type TradeContext = { characterName: string; revision: string };
export type LocalTradeComparison = {
  text: string;
  league: string;
  context: TradeContext;
  manualOffer?: { amount: string; currency: string };
};
export type TradeContextResult = { available: false } | ({ available: true } & TradeContext);

export type CompanionTradeApi = {
  getSettings(): Promise<{ enabled: boolean; hotkey: string; league: string; error?: string }>;
  configure(settings: { enabled: boolean; hotkey: string; league: string }): Promise<{
    enabled: boolean; hotkey: string; league: string; error?: string;
  }>;
  onSettingsChanged?(listener: (value: {
    enabled: boolean; hotkey: string; league: string; error?: string;
  }) => void): () => void;
  onItem(listener: (capture: { text: string; league: string; error?: string }) => void): () => void;
  dismiss(): void;
  getActiveContext(): Promise<TradeContextResult>;
  compareLocally(value: LocalTradeComparison): void;
  onContextRequest(listener: (requestId: number) => void): () => void;
  replyContext(requestId: number, value?: TradeContext): void;
  onCompareLocal(listener: (value: LocalTradeComparison) => void): () => void;
};

declare global {
  interface Window { companionTrade?: CompanionTradeApi }
}

/** Mount in the main renderer and source both props from the current build state. */
export function TradeMainWindowBridge({
  getContext,
  onCompareLocal,
}: {
  getContext: () => TradeContext | undefined;
  onCompareLocal: (value: LocalTradeComparison) => void;
}) {
  useEffect(() => {
    const api = window.companionTrade;
    if (!api) return;
    const offContext = api.onContextRequest((requestId) => {
      try {
        const context = getContext();
        if (context && context.characterName.trim() && context.revision) api.replyContext(requestId, context);
        else api.replyContext(requestId);
      } catch {
        api.replyContext(requestId);
      }
    });
    const offCompare = api.onCompareLocal(onCompareLocal);
    return () => { offContext(); offCompare(); };
  }, [getContext, onCompareLocal]);
  return null;
}
