import { Router } from 'express';
import { AuthService } from '../auth/AuthService.js';
import { authMiddleware } from '../auth/authMiddleware.js';
import { IdleEngine } from '../idle/IdleEngine.js';
import { StageEngine } from '../stage/StageEngine.js';
import { GachaService } from '../gacha/GachaService.js';
import { CharacterManager } from '../character/CharacterManager.js';
import { BaseManager } from '../base/BaseManager.js';
import { InventoryService } from '../inventory/InventoryService.js';
import { CodexService } from '../codex/CodexService.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';
import { createAuthRoutes } from './authRoutes.js';
import { createPlayerRoutes } from './playerRoutes.js';
import { createIdleRoutes } from './idleRoutes.js';
import { createCombatRoutes } from './combatRoutes.js';
import { createGachaRoutes } from './gachaRoutes.js';
import { createCharacterRoutes } from './characterRoutes.js';
import { createBuildingRoutes } from './buildingRoutes.js';
import { createInventoryRoutes } from './inventoryRoutes.js';
import { createCodexRoutes } from './codexRoutes.js';

export interface ServiceDependencies {
  authService: AuthService;
  idleEngine: IdleEngine;
  stageEngine: StageEngine;
  gachaService: GachaService;
  characterManager: CharacterManager;
  baseManager: BaseManager;
  inventoryService: InventoryService;
  codexService: CodexService;
  playerRepo: PlayerRepository;
  characterRepo: CharacterRepository;
}

export function createApiRouter(deps: ServiceDependencies): Router {
  const router = Router();
  const auth = authMiddleware(deps.authService);

  // Public routes (no auth)
  router.use('/auth', createAuthRoutes(deps.authService));

  // Protected routes (require auth)
  router.use('/player', auth, createPlayerRoutes(deps.playerRepo, deps.characterRepo));
  router.use('/idle', auth, createIdleRoutes(deps.idleEngine));
  router.use('/combat', auth, createCombatRoutes(deps.stageEngine));
  router.use('/gacha', auth, createGachaRoutes(deps.gachaService));
  router.use('/character', auth, createCharacterRoutes(deps.characterManager));
  router.use('/building', auth, createBuildingRoutes(deps.baseManager));
  router.use('/inventory', auth, createInventoryRoutes(deps.inventoryService));
  router.use('/codex', auth, createCodexRoutes(deps.codexService));

  return router;
}
