process.env.NODE_ENV = 'test'
process.env.PORT = process.env.E2E_PORT || '4100'
process.env.JWT_SECRET = process.env.JWT_SECRET || 'learnhub-e2e-secret-32-characters'
process.env.CORS_ORIGINS = 'http://localhost:5173'
process.env.ADMIN_EMAIL = 'admin@learnhub.example'
process.env.ADMIN_PASSWORD = 'LearnHub123!'
process.env.DEMO_EMAIL = 'demo@learnhub.example'
process.env.DEMO_PASSWORD = 'LearnHubDemo123!'
process.env.STRIPE_MOCK = '1'
process.env.MONGOMS_STARTUP_TIMEOUT = '180000'

import { MongoMemoryServer } from 'mongodb-memory-server'
import mongoose from 'mongoose'

const mongod = await MongoMemoryServer.create()
await mongoose.connect(mongod.getUri('learnhub_e2e'))

const { ensureSingleAdmin } = await import('../src/services/adminBootstrap.js')
const { seedCourses, seedDemoLearner } = await import('../src/services/seedCourses.js')
const { createApp } = await import('../src/app.js')
const { startOutboxWorker } = await import('../src/services/outbox.js')

await ensureSingleAdmin()
await seedCourses()
await seedDemoLearner()

const app = createApp()
const server = app.listen(Number(process.env.PORT), () => {
  console.log(`E2E LearnHub API listening on http://localhost:${process.env.PORT}`)
})
const stopOutbox = startOutboxWorker()

const shutdown = async () => {
  stopOutbox()
  server.close()
  await mongoose.disconnect().catch(() => undefined)
  await mongod.stop().catch(() => undefined)
  process.exit(0)
}

process.on('SIGTERM', () => void shutdown())
process.on('SIGINT', () => void shutdown())
