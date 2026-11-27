import test from 'node:test';
import assert from 'node:assert/strict';
import { guideQuestion, readGuide, recommendService } from '../js/guide-model.js';

test('existing Shopify stores are distinguished from new stores and other platforms', () => {
  assert.equal(recommendService(['sell', 'shopify', 'ready']), 'refonte');
  assert.equal(readGuide('sell.shopify.sections').type, 'sections');
  assert.equal(recommendService(['sell', 'new', 'ready']), 'shopify');
  assert.equal(recommendService(['sell', 'other', 'partial']), 'shopify');
});
test('presentation and application needs lead to different services', () => {
  assert.equal(recommendService(['present', 'launch', 'start']), 'site');
  assert.equal(recommendService(['app', 'subscription', 'partial']), 'saas');
  assert.equal(recommendService(['app', 'internal', 'ready']), 'saas');
});
test('an unsure visitor is guided by the visitor action, with no forced recommendation', () => {
  assert.equal(recommendService(['unsure', 'purchase', 'start']), 'shopify');
  assert.equal(recommendService(['unsure', 'discover', 'partial']), 'site');
  assert.equal(recommendService(['unsure', 'account', 'ready']), 'saas');
  assert.equal(recommendService(['unsure', 'unsure', 'start']), null);
  assert.equal(recommendService([]), null);
});

test('every branch offers a concrete next action and can prefill contact', () => {
  for (const goal of guideQuestion(0, []).choices) {
    for (const detail of guideQuestion(1, [goal.id]).choices) {
      const answers = [goal.id, detail.id];
      for (const priority of guideQuestion(2, answers).choices) {
        const completed = [...answers, priority.id];
        const project = readGuide(completed.join('.'));
        assert.equal(project.type, recommendService(completed));
        assert.equal(project.selections[2], priority);
        assert.ok(priority.action.fr && priority.action.en);
      }
    }
  }
});

test('contact ignores incomplete or inconsistent guide choices', () => {
  assert.equal(readGuide(null), null);
  assert.equal(readGuide('sell.shopify'), null);
  assert.equal(readGuide('sell.portfolio.mobile'), null);
  assert.equal(readGuide('sell.new.mobile'), null);
  assert.equal(readGuide('sell.new.sections'), null);
  assert.equal(readGuide('sell.other.first'), null);
  assert.equal(readGuide('unsure.__proto__.format'), null);
});
