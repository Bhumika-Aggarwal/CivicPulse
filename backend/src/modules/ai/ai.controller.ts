import { Request, Response } from 'express';
import { z } from 'zod';
import {
  analyzeComplaintDraft,
  isExternalLlmConfigured,
  summarizeComplaintAdvisory,
} from './ai.service.js';

const analyzeDraftSchema = z.object({
  title: z.string().min(3, 'Enter at least 3 characters in title').max(200),
  description: z.string().min(5, 'Enter at least 5 characters in description').max(2000),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

const summarizeSchema = z.object({
  complaintNumber: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  status: z.string().min(1),
  priority: z.string().min(1),
  departmentName: z.string().optional(),
  createdAt: z.string().optional(),
});

export function getAiHealth(_req: Request, res: Response): void {
  const llmEnabled = isExternalLlmConfigured();
  res.json({
    success: true,
    data: {
      advisoryOnly: true,
      mode: llmEnabled ? 'llm_with_deterministic_fallback' : 'deterministic_fallback',
      llmConfigured: llmEnabled,
      capabilities: [
        'category_suggestion',
        'priority_recommendation',
        'duplicate_detection',
        'triage_summarization',
      ],
    },
  });
}

export async function analyzeDraftController(req: Request, res: Response): Promise<void> {
  const parsed = analyzeDraftSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Provide a title and description to generate AI suggestions.',
        details: parsed.error.errors,
      },
    });
    return;
  }

  const analysis = await analyzeComplaintDraft(parsed.data);
  res.json({ success: true, data: analysis });
}

export async function summarizeController(req: Request, res: Response): Promise<void> {
  const parsed = summarizeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid complaint summary payload.',
        details: parsed.error.errors,
      },
    });
    return;
  }

  const summary = await summarizeComplaintAdvisory(parsed.data);
  res.json({ success: true, data: summary });
}
