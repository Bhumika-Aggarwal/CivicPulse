import { and, between, notInArray } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { complaints } from '../../db/schema/complaints.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import {
  CategoryCode,
  CategorySuggestion,
  detectDuplicatesSpatialText,
  DuplicateCandidate,
  DuplicateMatch,
  PriorityLevel,
  PriorityRecommendation,
  recommendPriorityDeterministic,
  suggestCategoryDeterministic,
  summarizeComplaintDeterministic,
} from './ai.engine.js';

export interface DraftAnalysisResult {
  advisoryOnly: true;
  mode: 'llm' | 'deterministic_fallback';
  categorySuggestion: CategorySuggestion;
  priorityRecommendation: PriorityRecommendation;
  potentialDuplicates: DuplicateMatch[];
  notice: string;
}

export interface ComplaintSummaryResult {
  advisoryOnly: true;
  mode: 'llm' | 'deterministic_fallback';
  summary: string;
  recommendedAction: string;
  priorityCheck: PriorityRecommendation;
}

export function isExternalLlmConfigured(): boolean {
  return Boolean(env.AI_API_KEY && env.AI_API_BASE_URL);
}

async function tryExternalLlmJson<T>(
  systemPrompt: string,
  userPrompt: string,
  fetcher: typeof fetch = fetch
): Promise<T | null> {
  if (!isExternalLlmConfigured()) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const baseUrl = env.AI_API_BASE_URL!.replace(/\/$/, '');
    const res = await fetcher(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.AI_API_KEY}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: env.AI_MODEL || 'gemini-2.5-flash',
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`LLM HTTP ${res.status}`);
    }

    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = payload.choices?.[0]?.message?.content;
    if (!raw) return null;

    return JSON.parse(raw) as T;
  } catch (err) {
    logger.warn({ err }, 'External LLM call unavailable; falling back to deterministic AI engine');
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function analyzeComplaintDraft(
  input: {
    title: string;
    description: string;
    latitude?: number;
    longitude?: number;
  },
  options?: {
    fetcher?: typeof fetch;
    overrideCandidates?: DuplicateCandidate[];
  }
): Promise<DraftAnalysisResult> {
  // 1. Deterministic baseline (always ready)
  let categorySuggestion = suggestCategoryDeterministic(input.title, input.description);
  let priorityRecommendation = recommendPriorityDeterministic(input.title, input.description);
  let mode: 'llm' | 'deterministic_fallback' = 'deterministic_fallback';

  // 2. Optional external LLM enhancement (never blocks or throws)
  if (isExternalLlmConfigured()) {
    const llmOut = await tryExternalLlmJson<{
      categoryCode?: CategoryCode;
      priority?: PriorityLevel;
      rationale?: string;
      confidence?: number;
    }>(
      'You are a civic triage assistant. Respond with JSON keys: categoryCode (CAT_POTHOLE|CAT_GARBAGE|CAT_WATER_LEAK|CAT_STREETLIGHT|CAT_TRAFFIC_SIGNAL), priority (LOW|MEDIUM|HIGH|URGENT), rationale, confidence (0-1).',
      `Title: ${input.title}\nDescription: ${input.description}`,
      options?.fetcher
    );

    if (llmOut?.categoryCode && llmOut?.priority) {
      const validCodes: CategoryCode[] = [
        'CAT_POTHOLE',
        'CAT_GARBAGE',
        'CAT_WATER_LEAK',
        'CAT_STREETLIGHT',
        'CAT_TRAFFIC_SIGNAL',
      ];
      if (validCodes.includes(llmOut.categoryCode)) {
        mode = 'llm';
        categorySuggestion = {
          ...categorySuggestion,
          categoryCode: llmOut.categoryCode,
          confidence: typeof llmOut.confidence === 'number' ? llmOut.confidence : 0.88,
          matchedSignals: ['llm-semantic-classification'],
        };
      }
      if (['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(llmOut.priority)) {
        priorityRecommendation = {
          ...priorityRecommendation,
          priority: llmOut.priority,
          rationale: llmOut.rationale || priorityRecommendation.rationale,
        };
      }
    }
  }

  // 3. Spatial + textual duplicate detection
  let candidates: DuplicateCandidate[] = options?.overrideCandidates ?? [];
  if (!options?.overrideCandidates && input.latitude !== undefined && input.longitude !== undefined) {
    try {
      const delta = 0.005; // ~550m bounding box
      candidates = await db
        .select({
          id: complaints.id,
          complaintNumber: complaints.complaintNumber,
          title: complaints.title,
          status: complaints.status,
          latitude: complaints.latitude,
          longitude: complaints.longitude,
        })
        .from(complaints)
        .where(
          and(
            between(complaints.latitude, input.latitude - delta, input.latitude + delta),
            between(complaints.longitude, input.longitude - delta, input.longitude + delta),
            notInArray(complaints.status, ['RESOLVED', 'CANCELLED', 'REJECTED'])
          )
        )
        .limit(50);
    } catch {
      // Standby / no DB configured -> graceful empty candidate set
      candidates = [];
    }
  }

  const potentialDuplicates =
    input.latitude !== undefined && input.longitude !== undefined
      ? detectDuplicatesSpatialText(
          {
            title: input.title,
            description: input.description,
            latitude: input.latitude,
            longitude: input.longitude,
          },
          candidates
        )
      : [];

  return {
    advisoryOnly: true,
    mode,
    categorySuggestion,
    priorityRecommendation,
    potentialDuplicates,
    notice:
      'AI predictions are advisory only and backed by deterministic fallback. Review suggestions before submitting.',
  };
}

export async function summarizeComplaintAdvisory(
  input: {
    complaintNumber: string;
    title: string;
    description: string;
    status: string;
    priority: string;
    departmentName?: string;
    createdAt?: string;
  },
  fetcher: typeof fetch = fetch
): Promise<ComplaintSummaryResult> {
  const det = summarizeComplaintDeterministic(input);
  const priorityCheck = recommendPriorityDeterministic(input.title, input.description);
  let mode: 'llm' | 'deterministic_fallback' = 'deterministic_fallback';
  let summary = det.summary;
  let recommendedAction = det.recommendedAction;

  if (isExternalLlmConfigured()) {
    const llmOut = await tryExternalLlmJson<{ summary?: string; recommendedAction?: string }>(
      'Summarize this civic complaint in 2 concise sentences for a municipal supervisor and provide 1 recommendedAction. Respond as JSON {summary, recommendedAction}.',
      JSON.stringify(input),
      fetcher
    );
    if (llmOut?.summary && llmOut?.recommendedAction) {
      mode = 'llm';
      summary = llmOut.summary;
      recommendedAction = llmOut.recommendedAction;
    }
  }

  return {
    advisoryOnly: true,
    mode,
    summary,
    recommendedAction,
    priorityCheck,
  };
}
