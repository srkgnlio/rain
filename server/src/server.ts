import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { ConfigManager } from './config/ConfigManager.js';
import { getPool, initializeDatabase } from './db/database.js';
import {
  PlayerRepository,
  CharacterRepository,
  InventoryRepository,
  BuildingRepository,
  CodexRepository,
  GachaLogRepository,
} from './db/repositories/index.js';
import { AuthService } from './auth/AuthService.js';
import { ErosionManager } from './erosion/ErosionManager.js';
import { InventoryService } from './inventory/InventoryService.js';
import { BaseManager } from './base/BaseManager.js';
import { CharacterManager } from './character/CharacterManager.js';
import { IdleEngine } from './idle/IdleEngine.js';
import { StageEngine } from './stage/StageEngine.js';
import { GachaService } from './gacha/GachaService.js';
import { CodexService } from './codex/CodexService.js';
import { createApiRouter } from './routes/index.js';
import { errorHandler } from './middleware/errorHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

(async () => {
  // 1. Load and validate all game configs
  const config = ConfigManager.getInstance();
  config.load();

  // 2. Initialize database
  const pool = getPool();
  await initializeDatabase(pool);

  // 3. Create repository instances
  const playerRepo = new PlayerRepository(pool);
  const characterRepo = new CharacterRepository(pool);
  const inventoryRepo = new InventoryRepository(pool);
  const buildingRepo = new BuildingRepository(pool);
  const codexRepo = new CodexRepository(pool);
  const gachaLogRepo = new GachaLogRepository(pool);

  // 4. Create service instances
  const authService = new AuthService(pool, config);
  const erosionManager = new ErosionManager(playerRepo, config);
  const inventoryService = new InventoryService(inventoryRepo);
  const baseManager = new BaseManager(buildingRepo, playerRepo, config);
  const characterManager = new CharacterManager(
    characterRepo, playerRepo, config, erosionManager, inventoryService,
  );
  const idleEngine = new IdleEngine(playerRepo, buildingRepo, config, erosionManager);
  const stageEngine = new StageEngine(
    playerRepo, characterRepo, config, erosionManager, inventoryService, characterManager,
  );
  const gachaService = new GachaService(
    config, characterRepo, playerRepo, codexRepo, gachaLogRepo, inventoryService, erosionManager,
  );
  const codexService = new CodexService(codexRepo, config);

  // 5. Create Express app
  const app = express();
  app.use(cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    credentials: true,
  }));
  app.use(express.json());

  // 6. Mount API router
  const apiRouter = createApiRouter({
    authService,
    idleEngine,
    stageEngine,
    gachaService,
    characterManager,
    baseManager,
    inventoryService,
    codexService,
    playerRepo,
    characterRepo,
  });
  app.use('/api', apiRouter);

  // Health check
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // 7. In production, serve the built frontend static files
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(clientDistPath));
    // SPA fallback: any non-API route returns index.html
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  // 8. Register error handler (must be after routes)
  app.use(errorHandler);

  // 9. Start server
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`[Rain City Necropolis] Server running on port ${PORT}`);
    console.log(`  Environment: ${process.env.NODE_ENV || 'development'}`);
    if (process.env.NODE_ENV === 'production') {
      console.log(`  Serving frontend from: ${clientDistPath}`);
    }
  });
})();

export default {};
