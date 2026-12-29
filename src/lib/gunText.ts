import { howToUnlock, type Access, type Armory, type Offer } from './gunData';

// Words for the gun builder: slots, sellers, and unlocks.
const SLOT_WORDS: Record<string, string> = {
  mod_pistol_grip: 'Pistol grip', mod_pistolgrip: 'Pistol grip', mod_magazine: 'Magazine', mod_reciever: 'Receiver', mod_stock: 'Stock', mod_stock_akms: 'Stock', mod_stock_axis: 'Stock', mod_charge: 'Charging handle',
  mod_barrel: 'Barrel', mod_handguard: 'Handguard', mod_muzzle: 'Muzzle', mod_gas_block: 'Gas block', mod_scope: 'Sight or mount', mod_foregrip: 'Foregrip', mod_sight_front: 'Front sight',
  mod_sight_rear: 'Rear sight', mod_mount: 'Mount', mod_tactical: 'Tactical', mod_launcher: 'Launcher', mod_bipod: 'Bipod', mod_trigger: 'Trigger', mod_hammer: 'Hammer', mod_catch: 'Catch',
  mod_flashlight: 'Light', mod_nvg: 'Rail',
};
export function slotName(s: string): string {
  const plain = s.replace(/(_?\d+)+$/, '');
  const text = SLOT_WORDS[s] ?? SLOT_WORDS[plain] ?? plain.replace(/^mod_/, '').replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const traderName = (a: Armory, id?: string) => a.shopFile.traders[a.shopFile.traderIds.indexOf(id ?? '')] ?? 'Trader';
export const questName = (a: Armory, id: string) => a.shopFile.quests[id] ?? 'a quest';
export const where = (a: Armory, o: Offer) => (o.from === 'trader' ? `${traderName(a, o.trader)} level ${o.level}` : o.from === 'flea' ? 'Flea market' : 'Barter or craft');

export function unlockText(a: Armory, id: string, who: Access): string {
  const u = howToUnlock(a, id, who);
  if (!u) return a.shopFile.offers[id]?.b != null ? 'barter or craft' : 'not sold, find it in raid';
  if (u.flea != null) return who.flea ? `flea market at level ${u.flea}` : 'flea market only';
  const trader = traderName(a, u.trader);
  const level = (who.ll[u.trader!] ?? 1) < u.level! ? `${trader} level ${u.level}` : '';
  return [level, u.quest ? `${level ? 'quest' : `${trader}, quest`} ${questName(a, u.quest)}` : ''].filter(Boolean).join(' and ') || trader;
}
