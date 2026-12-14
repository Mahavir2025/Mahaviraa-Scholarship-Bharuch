export type PreparationKit = Readonly<{ title: string; href: string }>;
export function resolvePreparationKit(raw: string | undefined, now: number): { link: PreparationKit; withdrawAt: number | null } | null;
