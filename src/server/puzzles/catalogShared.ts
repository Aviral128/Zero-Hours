import type { PublicChallenge } from '../../shared/types.ts';
import type { ValidationRule } from './validators.ts';

export interface ServerChallengeDef extends PublicChallenge {
  validationRule: ValidationRule;
  evidenceReward?: {
    itemKey: string;
    title: string;
    category: string;
    content: string;
  };
}

export const PYTHON_SYNTAX_REFERENCE = {
  id: 'python-ref',
  title: 'Facility Python 3 Console',
  type: 'SYNTAX_REF' as const,
  content:
    'Python 3.x runtime active. Read every line carefully, check syntax and loop bounds, and verify the exact result before submitting.',
};
