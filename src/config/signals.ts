export type ConfigSignalAilments = {
	Bleed: number;
	Poison: number;
	Ignite: number;
	Shock: number;
	Chill: number;
	Freeze: number;
	Electrocute: number;
	Pin: number;
};

export type ConfigSignalAilmentDurations = {
	Shock: number;
	Ignite: number;
	Chill: number;
	Bleed: number;
	Poison: number;
};

export type ConfigSignalChances = {
	Blind: number;
	Daze: number;
	Impale: number;
	FireExposure: number;
	ColdExposure: number;
	LightningExposure: number;
};

export type ConfigSignalSkill = {
	name: string;
	group: number;
	weaponSet: number;
	skillTypes: string[];
	supports: string[];
	/** R-09u: its supports that break Armour with its Physical hits and give an Endurance Charge for it. */
	breakChargeSupports?: string[];
	ailments: ConfigSignalAilments;
	ailmentDurations: ConfigSignalAilmentDurations;
	/** R-09x: `ailments.Poison` with the box "Is the enemy Poisoned?" ticked; only when a skill of the build poisons. */
	poisonChanceWhenPoisoned?: number;
	chances: ConfigSignalChances;
	critChance: number;
	speed: number;
	hitChance: number;
	hitRate: number;
	/** Skill's own `Multiplier:ComboStacksMax` BASE (R-09j); 0 when it has none. */
	comboStacksMax: number;
	/** R-17m: 1-based index of the skill among its group's skills (PoB's `mainActiveSkill` numbering). */
	skill?: number;
};

export type ConfigSignalNotable = {
	name: string;
	weaponSet: number;
};

export type ConfigSignalPassives = {
	keystones: string[];
	notables: ConfigSignalNotable[];
};

export type ConfigSignalUnique = {
	name: string;
	slot: string;
	weaponSet: number;
};

export type ConfigSignalFlags = {
	CanGainRage: boolean;
	CanWither: boolean;
	ApplyCriticalWeakness: boolean;
	CanHaveTailwind: boolean;
	CanArmourBreak: boolean;
	CanApplyFireExposure: boolean;
	CanApplyColdExposure: boolean;
	CanApplyLightningExposure: boolean;
	Onslaught: boolean;
	ArcaneSurge: boolean;
	UnholyMight: boolean;
	EldritchEmpowerment: boolean;
	Unravelling: boolean;
	HaveMaximumPowerCharges: boolean;
	HaveMaximumFrenzyCharges: boolean;
	HaveMaximumEnduranceCharges: boolean;
	LowLife: boolean;
	FullLife: boolean;
};

export type ConfigSignalMaxima = {
	PowerChargesMax: number;
	FrenzyChargesMax: number;
	EnduranceChargesMax: number;
	MaximumRage: number;
	ComboStacksMax: number;
	WindDancerStacksLimit: number;
	ScavengedPlatingStacksLimit: number;
	EnergyShield: number;
	Life?: number;
	MaximumValour?: number;
};

export type ConfigSignals = {
	mainSkill: {
		name: string;
		skillTypes: string[];
	};
	passives: ConfigSignalPassives;
	uniques: ConfigSignalUnique[];
	flags: ConfigSignalFlags;
	maxima: ConfigSignalMaxima;
	skills: ConfigSignalSkill[];
};

export type ConfigSignalsResult = {
	signals: ConfigSignals;
};
