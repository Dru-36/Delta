// The app's only server code: an AI endpoint for reading meal descriptions, the Google
// Health (Fitbit) connection and review reminders by Web Push (with a cron run every 5 minutes). Everything else is static assets; wrangler.jsonc sends only
// /api/* here (run_worker_first).
import { handleMealParse, type Env as MealEnv } from './handler'
import { handleCallback, handleConnect, handleDays, handleDisconnect, handleStatus, type HealthEnv } from './health'
import { handleKey, handleSchedule, handleSubscribe, handleTest, handleUnsubscribe, runPushCron, type PushEnv } from './push'

export type Env = MealEnv & HealthEnv & PushEnv

/** The bit of the Workers ExecutionContext the cron run uses. */
interface Ctx {
  waitUntil(promise: Promise<unknown>): void
}

const routes: Record<string, { method: 'GET' | 'POST' | 'PUT'; handle: (request: Request, env: Env) => Promise<Response> }> = {
  '/api/meal-parse': { method: 'POST', handle: (r, e) => handleMealParse(r, e) },
  '/api/health/connect': { method: 'POST', handle: (r, e) => handleConnect(r, e) },
  '/api/health/callback': { method: 'GET', handle: (r, e) => handleCallback(r, e) },
  '/api/health/status': { method: 'GET', handle: (r, e) => handleStatus(r, e) },
  '/api/health/disconnect': { method: 'POST', handle: (r, e) => handleDisconnect(r, e) },
  '/api/health/days': { method: 'GET', handle: (r, e) => handleDays(r, e) },
  '/api/push/key': { method: 'GET', handle: (r, e) => handleKey(r, e) },
  '/api/push/subscribe': { method: 'POST', handle: (r, e) => handleSubscribe(r, e) },
  '/api/push/unsubscribe': { method: 'POST', handle: (r, e) => handleUnsubscribe(r, e) },
  '/api/push/schedule': { method: 'PUT', handle: (r, e) => handleSchedule(r, e) },
  '/api/push/test': { method: 'POST', handle: (r, e) => handleTest(r, e) },
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url)
    const route = Object.hasOwn(routes, pathname) ? routes[pathname] : undefined
    if (route) {
      if (request.method !== route.method) return new Response(null, { status: 405, headers: { Allow: route.method } })
      return route.handle(request, env)
    }
    if (pathname.startsWith('/api/')) return new Response(null, { status: 404 })
    return env.ASSETS.fetch(request)
  },

  /** Cron Trigger (every 5 minutes): sends the review reminders that are due. */
  async scheduled(_controller: unknown, env: Env, ctx: Ctx): Promise<void> {
    ctx.waitUntil(runPushCron(env).catch((e: unknown) => console.warn('push: cron failed', e instanceof Error ? e.message : '')))
  },
}
