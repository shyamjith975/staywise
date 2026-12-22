import { SubscriptionTierId } from '../../types';

/**
 * Single source of truth for per-plan Building & Room limits.
 * Browser-safe (no Node crypto imports). Update these numbers anytime after final confirmation.
 */
export const PLAN_BUILDING_ROOM_LIMITS: Record<
  SubscriptionTierId,
  { maxBuildings: number; maxRooms: number; isUnlimited: boolean; label: string }
> = {
  starter: {
    maxBuildings: 1,
    maxRooms: 1,
    isUnlimited: false,
    label: '1 Building • 1 Room'
  },
  growth_pro: {
    maxBuildings: 5,
    maxRooms: 15,
    isUnlimited: false,
    label: '5 Buildings • 15 Rooms'
  },
  enterprise: {
    maxBuildings: 999999,
    maxRooms: 999999,
    isUnlimited: true,
    label: 'Unlimited Buildings • Unlimited Rooms'
  }
};

export function getPlanLimits(planId?: string | null) {
  const key = (planId || 'starter') as SubscriptionTierId;
  return PLAN_BUILDING_ROOM_LIMITS[key] || PLAN_BUILDING_ROOM_LIMITS.starter;
}
