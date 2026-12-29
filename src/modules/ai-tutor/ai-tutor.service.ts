import { Inject, Injectable } from '@nestjs/common';
import {
  buildPronunciationExplanationPrompt,
  PRONUNCIATION_EXPLANATION_SYSTEM_INSTRUCTION,
  type PronunciationExplanationPromptInput,
} from './prompts/pronunciation-explanation.prompt';
import {
  GEMINI_PROVIDER,
  type IGeminiProvider,
} from './providers/gemini.provider';

@Injectable()
export class AiTutorService {
  constructor(
    @Inject(GEMINI_PROVIDER)
    private readonly geminiProvider: IGeminiProvider,
  ) {}

  assertConfigured(): void {
    this.geminiProvider.assertConfigured();
  }

  async explainPronunciation(input: PronunciationExplanationPromptInput) {
    const userPrompt = buildPronunciationExplanationPrompt(input);
    return this.geminiProvider.generateText({
      systemInstruction: PRONUNCIATION_EXPLANATION_SYSTEM_INSTRUCTION,
      userPrompt,
    });
  }
}
