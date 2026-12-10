import type { MapInfo } from '../lib/mapProjection';
import { stepRaidMaps } from '../lib/maps';
import raw from './field-data.json';

// Built by scripts/build_field_data.py. Sources and licences are in `attribution`.
export type StepImage = { full: string; thumb: string; caption: string };
export type StepPin = { map: string; floor: number | null; x: number; z: number };
export type StepField = {
  pins?: StepPin[];
  guide?: { section: string; text: string; url: string; images: StepImage[] };
};
export type ItemRef = { name: string; icon: string | null; wiki: string };

type FieldData = {
  built_at: string;
  attribution: Record<string, string>;
  maps: Record<string, MapInfo>;
  steps: Record<string, StepField>;
  items: Record<string, ItemRef[]>;
};

export const fieldData = raw as unknown as FieldData;
export const stepField = (stepId: string): StepField => fieldData.steps[stepId] ?? {};
// Raid maps of a step: the maps in its label and the maps where it has a pin.
export const stepMaps = (step: { id: string; map: string }): string[] => stepRaidMaps(step.map, (stepField(step.id).pins ?? []).map((p) => p.map));
export const itemRefs = (label: string): ItemRef[] => fieldData.items[label] ?? [];
