import { runDesktopBackground, runDesktopServer } from './server.mjs'

(process.argv.includes('--background') ? runDesktopBackground() : runDesktopServer()).catch((error) => {
  console.error('[life-planner] desktop server could not start', error?.code || error?.message)
  process.exitCode = 1
})
