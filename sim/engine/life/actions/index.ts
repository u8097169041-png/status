import type { ActionDef } from '../../actions';
import { CAREER_ACTIONS } from './career';
import { LEARN_ACTIONS } from './learn';
import { LIVING_ACTIONS } from './living';

export const ACTIONS: ActionDef[] = [...LEARN_ACTIONS, ...CAREER_ACTIONS, ...LIVING_ACTIONS];
