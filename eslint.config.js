/**
 * `npm run lint` finds bugs, not style: mostly a name used before its line or
 * never defined, which once froze a child's game.
 */
import globals from 'globals';

const rules = {
  'no-undef': 'error',
  // Functions are hoisted, and a later `const` read from inside a function that
  // runs afterwards is fine; only a use in the declaring scope itself can throw.
  'no-use-before-define': ['error', { functions: false, classes: true, variables: false }],
  'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
  'no-const-assign': 'error',
  'no-import-assign': 'error',
  'no-dupe-keys': 'error',
  'no-dupe-class-members': 'error',
  'no-dupe-else-if': 'error',
  'no-duplicate-case': 'error',
  'no-unreachable': 'error',
  'no-self-assign': 'error',
  'no-fallthrough': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
};

const files = (patterns, env, sourceType = 'module') => ({
  files: patterns,
  languageOptions: { ecmaVersion: 'latest', sourceType, globals: env },
  rules,
});

export default [
  // An old worker kept word for word for the update tests.
  { ignores: ['tests/lib/*.fixture.js'] },
  files(['js/**/*.js'], globals.browser),
  files(['sw.js', 'sw-bb.js'], globals.serviceworker, 'script'),
  // The old bridge names its release in an unread constant; the file is left byte for byte.
  { files: ['sw.js'], rules: { 'no-unused-vars': ['error', { ...rules['no-unused-vars'][1], varsIgnorePattern: '^BRIDGE$' }] } },
  // Tests and scripts run in Node, and hand functions to the page to run there.
  files(['scripts/**/*.mjs', 'tests/**/*.mjs', 'eslint.config.js'], { ...globals.node, ...globals.browser }),
];
