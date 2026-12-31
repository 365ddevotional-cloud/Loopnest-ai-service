import test from 'node:test';import assert from 'node:assert/strict';import {comboPreviewQuote} from '../shared/natural-voice';
test('combo preview remains non-purchasable and uses local display-only estimates',()=>{
 assert.deepEqual(comboPreviewQuote('USD'),{currency:'USD',estimateMajor:7.99,available:false});
 assert.deepEqual(comboPreviewQuote('NGN',1),{currency:'NGN',estimateMajor:11100,available:false});
 assert.equal(comboPreviewQuote('GBP',0.787).estimateMajor,7.99*0.787);
 assert.deepEqual(comboPreviewQuote('EUR',NaN),{currency:'EUR',available:false});
});
