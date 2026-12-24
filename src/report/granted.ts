/**
 * R-11-granted (spec/R-11.md): the guide's item that grants the skill of a `group:` row. Compare ranks such a
 * group like any other, but the player gets it by wearing the item, not by socketing a gem.
 */
import type { Usable } from "../compare/types.ts";

/** "Sol Mast (Weapon 1 Swap)", or undefined when no item of the guide grants the row's skill (R-08-usable). */
export const granterText = ({ grantedBy }: Usable): string | undefined =>
	grantedBy && `${grantedBy.item} (${grantedBy.slot})`;
