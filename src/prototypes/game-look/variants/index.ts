// PROTOTYPE: the three game-look variants, in picker order.
import './backyard.css';
import './arcade.css';
import './paper.css';
import { arcade } from './arcade';
import { backyard } from './backyard';
import { paper } from './paper';
import type { Variant } from './types';

export const VARIANTS: readonly Variant[] = [backyard, arcade, paper];
