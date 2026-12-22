import assert from 'node:assert/strict';
import { classifySourceNoop } from './poe2-phase33-source-dispositions.mjs';

assert.equal(classifySourceNoop({ sourceIds: ['dummy_stat_display_nothing'], valuesById: {} }), 'source-noop');
assert.equal(classifySourceNoop({ sourceIds: ['dummy_stat_display_nothing'], valuesById: {
  dummy_stat_display_nothing: 0,
} }), 'source-noop');
assert.equal(classifySourceNoop({ sourceIds: ['dummy_stat_display_nothing'], valuesById: {
  dummy_stat_display_nothing: 1,
} }), undefined);
assert.equal(classifySourceNoop({ sourceIds: ['base_cooldown_speed_+%'], valuesById: {} }), undefined);
