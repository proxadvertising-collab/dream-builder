import { withKit } from '../geometry';
import type { Spec } from '../spec';
import { generateBracket } from './bracket';
import { generateEnclosure } from './enclosure';
import { generateOrganizer } from './organizer';
import { generateSpeaker } from './speaker';
import type { GenerationResult } from './types';

export type { GenerationResult, GeneratedPart } from './types';

export function generate(spec: Spec): Promise<GenerationResult> {
  return withKit((k) => {
    switch (spec.family) {
      case 'enclosure':
        return generateEnclosure(k, spec);
      case 'bracket':
        return generateBracket(k, spec);
      case 'organizer':
        return generateOrganizer(k, spec);
      case 'speaker':
        return generateSpeaker(k, spec);
    }
  });
}
