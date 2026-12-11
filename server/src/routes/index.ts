import { Request, Response, Router } from 'express';
import { prisma } from '../config/prisma';
import { openApiSpec, renderSwaggerHtml } from '../docs/openapi';
import alertRoutes from './alert.routes';
import analyticsRoutes from './analytics.routes';
import auditRoutes from './audit.routes';
import authRoutes from './auth.routes';
import behaviourRoutes from './behaviour.routes';
import caseRoutes from './case.routes';
import copilotRoutes from './copilot.routes';
import customerRoutes from './customer.routes';
import dashboardRoutes from './dashboard.routes';
import deviceRoutes from './device.routes';
import muleRoutes from './mule.routes';
import networkRoutes from './network.routes';
import riskEngineRoutes from './riskEngine.routes';
import simulatorRoutes from './simulator.routes';
import transactionRoutes from './transaction.routes';

const router = Router();

router.get('/health', async (_req: Request, res: Response) => {
  const timestamp = new Date().toISOString();
  const uptimeSeconds = Math.round(process.uptime());

  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      success: true,
      message: 'RiskPulse API is healthy',
      data: {
        status: 'ok',
        uptimeSeconds,
        database: 'connected',
        timestamp,
      },
    });
  } catch (error) {
    console.error('[HealthCheck] Database connectivity failed:', error);
    res.status(503).json({
      success: false,
      message: 'Service unavailable: database connection failed',
      data: {
        status: 'degraded',
        uptimeSeconds,
        database: 'disconnected',
        timestamp,
      },
    });
  }
});

router.get('/docs.json', (_req: Request, res: Response) => {
  res.status(200).json(openApiSpec);
});

router.get('/docs', (_req: Request, res: Response) => {
  res.status(200).type('html').send(renderSwaggerHtml('/api/docs.json'));
});

router.use('/auth', authRoutes);
router.use('/customers', customerRoutes);
router.use('/devices', deviceRoutes);
router.use('/behaviour', behaviourRoutes);
router.use('/transactions', transactionRoutes);
router.use('/alerts', alertRoutes);
router.use('/network', networkRoutes);
router.use('/mules', muleRoutes);
router.use('/risk-engine', riskEngineRoutes);
router.use('/simulator', simulatorRoutes);
router.use('/audit', auditRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/cases', caseRoutes);
router.use('/copilot', copilotRoutes);
router.use('/dashboard', dashboardRoutes);

export default router;
