import { tanstackConfig } from '@tanstack/eslint-config'
export default [...tanstackConfig, { ignores: ['src/routeTree.gen.ts'] }]
