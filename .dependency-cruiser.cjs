/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-may-not-import-shell',
      comment:
        'Domain code must be pure — no browser globals, no side effects. ' +
        'Enforced per AG-SAD-007 §4.1.',
      severity: 'error',
      from: { path: 'packages/core/src/domain' },
      to: { path: 'packages/core/src/shell' },
    },
    {
      name: 'no-circular-deps',
      comment: 'Circular dependencies make the build unpredictable.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    tsPreCompilationDeps: true,
    tsConfig: {
      fileName: 'tsconfig.base.json',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
    reporterOptions: {
      dot: {
        collapsePattern: 'node_modules/[^/]+',
      },
    },
  },
};
