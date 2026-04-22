import { z } from 'zod';

export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  displayName: z.string().nullable().optional(),
  role: z.enum(['student', 'admin']).default('student'),
  onboarding_completed: z.boolean().default(false),
  streak: z.number().default(0),
  total_xp: z.number().default(0),
});

export type User = z.infer<typeof UserSchema>;
