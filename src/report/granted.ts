/**
 * R-11-granted (spec/R-11.md): the guide's item or passive that grants the skill of a `group:` row. Compare ranks such
 * a group like any other, but the player gets it with the item or the passive, not by socketing a gem.
 */
import type { Usable } from "../compare/types.ts";

/** "Sol Mast (Weapon 1 Swap)", "Essence of Virtue (Gemling Legionnaire)"; undefined when nothing the guide has grants it. */
export const granterText = ({ grantedBy }: Usable): string | undefined =>
	grantedBy &&
	(grantedBy.slot ? `${grantedBy.item} (${grantedBy.slot})` : grantedBy.item);
