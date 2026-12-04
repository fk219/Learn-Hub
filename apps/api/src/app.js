import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import mongoose from 'mongoose'
import authRoutes from './routes/auth.js'
import coursesRoutes from './routes/courses.js'
import adminRoutes from './routes/admin.js'
import meRoutes from './routes/me.js'
import paymentsRoutes from './routes/payments.js'
import webhookRoutes from './routes/webhooks.js'

export function createApp() {
  const app = express()

  app.use(helmet())

  const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:3001,https://learnhub.furqankhan.dev,https://learnhub-admin.furqankhan.dev')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

  app.use(cors({
    origin: allowedOrigins,
    credentials: true,
  }))

  app.get('/api/health', (req, res) => {
    res.json({ ok: true })
  })

  app.get('/api/ready', (req, res) => {
    const connected = mongoose.connection.readyState === 1
    res.status(connected ? 200 : 503).json({ ok: connected, db: connected })
  })

  app.use('/api/webhooks', webhookRoutes)

  app.use(express.json())

  app.use('/api/auth', authRoutes)
  app.use('/api/courses', coursesRoutes)
  app.use('/api/me', meRoutes)
  app.use('/api/payments', paymentsRoutes)
  app.use('/api/admin', adminRoutes)

  app.use((err, req, res, next) => {
    const zodIssues = err?.issues
    if (Array.isArray(zodIssues)) {
      res.status(400).json({ error: { message: 'Validation error' } })
      return
    }
    if (err?.statusCode) {
      res.status(err.statusCode).json({ error: { message: err.message } })
      return
    }
    res.status(500).json({ error: { message: 'Internal server error' } })
  })

  return app
}
