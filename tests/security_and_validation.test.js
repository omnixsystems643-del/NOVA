'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateProfileSchema, isSafeHttpUrl } = require('../public/security');

const DEFAULT_CONFIG = {
  profileName: 'NOVA SPATIAL OBSIDIAN',
  orb: {
    style: 'neural-core',
    primaryColor: '#54DFFF',
    size: 80,
    appearanceMode: 'automatic',
    stateOverrides: {
      IDLE: '#54DFFF',
      LISTENING: '#54DFFF',
      THINKING: '#887BFF',
      ANALYZING: '#54DFFF',
      SPEAKING: '#54DFFF',
      EXECUTING: '#54DFFF',
      SUCCESS: '#34D399',
      ERROR: '#F59E0B'
    }
  },
  theme: { name: 'obsidian' },
  dashboard: { layout: 'spatial-command' }
};

test('Profile schema validation accepts NOVA SPATIAL OBSIDIAN', () => {
  const res = validateProfileSchema(DEFAULT_CONFIG, DEFAULT_CONFIG);
  assert.equal(res.valid, true);
  assert.equal(res.config.orb.primaryColor, '#54DFFF');
  assert.equal(res.config.orb.size, 80);
});

test('Profile schema validation rejects invalid hex colors, sizes, themes, and layouts', () => {
  const badColor = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  badColor.orb.primaryColor = 'red;background:url(javascript:alert(1))';
  assert.equal(validateProfileSchema(badColor, DEFAULT_CONFIG).valid, false);

  const badSize = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  badSize.orb.size = 500;
  assert.equal(validateProfileSchema(badSize, DEFAULT_CONFIG).valid, false);

  const badLayout = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  badLayout.dashboard.layout = 'evil-layout';
  assert.equal(validateProfileSchema(badLayout, DEFAULT_CONFIG).valid, false);

  const badTheme = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  badTheme.theme.name = 'unknown-theme';
  assert.equal(validateProfileSchema(badTheme, DEFAULT_CONFIG).valid, false);
});

test('URL sanitizer rejects javascript: and data: URIs', () => {
  assert.equal(isSafeHttpUrl('https://example.com/docs'), true);
  assert.equal(isSafeHttpUrl('http://localhost:3000'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
});
