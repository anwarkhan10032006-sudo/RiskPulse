import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import apiRoutes from './routes';

const app = express();

// Trust proxy headers when deployed behind Render / reverse proxies
app.set('trust proxy', 1);

// Security & HTTP middleware
app.use((req, res, next) => {
  if (req.path === '/api/docs') {
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'],
          imgSrc: ["'self'", 'data:', 'https://cdn.jsdelivr.net'],
          connectSrc: ["'self'"],
        },
      },
    })(req, res, next);
    return;
  }
  helmet()(req, res, next);
});
app.use(
  cors({
    origin: env.corsOrigins,
    credentials: true,
  })
);
app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '6mb' }));
app.use(express.urlencoded({ extended: true, limit: '6mb' }));

// API routes
app.use('/api', apiRoutes);

// Friendly root status route
app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    service: 'RiskPulse API',
    docs: '/api/docs',
    health: '/api/health',
  });
});

// 404 & centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
