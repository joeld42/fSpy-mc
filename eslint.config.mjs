import neostandard, { plugins } from 'neostandard'

export default [
  { ignores: ['out/**', 'dist/**', 'build/**', 'tools/**'] },
  ...neostandard({ ts: true }),
  {
    // Match the style the codebase was written in (formerly tslint-config-standard
    // with these overrides), so linting doesn't demand a sweeping reformat
    plugins: { '@stylistic': plugins['@stylistic'] },
    rules: {
      eqeqeq: 'off',
      '@stylistic/space-before-function-paren': ['error', { anonymous: 'always', named: 'never', asyncArrow: 'always' }]
    }
  }
]
