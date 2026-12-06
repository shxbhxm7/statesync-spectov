import test from 'node:test';
import assert from 'node:assert/strict';
import {createDemoLimiter} from './demoLimits.js';
test('limits creation, resets windows, separates actions',()=>{let time=0;const allow=createDemoLimiter({now:()=>time});for(let i=0;i<20;i++)assert.equal(allow('demo'),true);assert.equal(allow('demo'),false);assert.equal(allow('join'),true);time=3600000;assert.equal(allow('demo'),true);});
