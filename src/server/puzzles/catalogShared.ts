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
  title: 'Python 3 Quick Help',
  type: 'SYNTAX_REF' as const,
  content:
    'Python 3 console is active. Read each line step by step, check your math and symbols carefully, and double-check your final answer before submitting.',
};
