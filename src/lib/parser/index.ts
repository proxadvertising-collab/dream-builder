import type { IntentParser } from '../spec';
import { bedrockParser } from './bedrock';
import { localParser } from './local';

/** INTENT_PARSER=bedrock turns on Amazon Bedrock; anything else uses the offline parser. */
export function getParser(): IntentParser {
  return process.env.INTENT_PARSER === 'bedrock' ? bedrockParser() : localParser;
}
