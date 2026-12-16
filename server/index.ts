import { buildApp, startCleanup } from './app.ts'

const PORT = Number(process.env.PORT ?? 3001)
// In a container (Railway/Render/Docker) listen on all interfaces; locally only on this machine.
const HOST = process.env.HOST ?? (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1')

const app = await buildApp({ logger: true })
startCleanup()
await app.listen({ port: PORT, host: HOST })

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close()
    process.exit(0)
  })
}
