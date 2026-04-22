import { z } from 'zod';

export const FlashcardSchema = z.object({
  id: z.string(),
  paper_id: z.string(),
  user_id: z.string(),
  front: z.string(),
  back: z.string(),
  created_at: z.string(),
});

export type Flashcard = z.infer<typeof FlashcardSchema>;
