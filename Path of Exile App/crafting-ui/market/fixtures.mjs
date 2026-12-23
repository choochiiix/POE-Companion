// Synthetic contract payloads based on poe.ninja's documented economy DTOs; never live prices.
export const exchangeFixture = {
  core: {
    primary: 'Exalted Orb',
    secondary: 'Chaos Orb',
    rates: { 2: 0.25, ignored: null },
    items: [
      { id: 12, name: 'Chaos Orb', icon: 'https://poe.ninja/images/chaos.png' },
      { id: 'Exalted Orb', name: 'Exalted Orb', icon: 'https://web.poecdn.com/image/exalted.png' },
    ],
  },
  lines: [
    {
      id: 12,
      primaryValue: 4,
      volumePrimaryValue: 800,
      maxVolumeCurrency: 2,
      maxVolumeRate: 0.25,
      sparkline: { data: [0.2, -0.1, 0.25] },
    },
  ],
};
export const stashFixture = {
  lines: [
    {
      id: 8,
      itemId: 'Unique:Test',
      name: 'Test Relic',
      baseType: 'Test Relic',
      variant: 'Dawn',
      corrupted: false,
      primaryValue: 3.5,
      listingCount: 7,
      icon: 'https://poe.ninja/images/relic.png',
      sparkLine: [3, 3.5],
      explicitModifiers: [{ text: 'Test modifier' }],
    },
  ],
};
