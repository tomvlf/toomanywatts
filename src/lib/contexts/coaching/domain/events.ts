import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		PlanGenerated: { id: ID; revision: number; auditId: ID };
		PlanAdapted: { id: ID };
	}
}
