import { z } from 'zod';

export const PaperSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  title: z.string(),
  content: z.string(),
  created_at: z.string(), // ISO String
});

export type Paper = z.infer<typeof PaperSchema>;
