import { describe, it, expect } from 'vitest';
import {
  detectDuplicatesSpatialText,
  recommendPriorityDeterministic,
  suggestCategoryDeterministic,
  summarizeComplaintDeterministic,
} from '../modules/ai/ai.engine.js';
import { analyzeComplaintDraft, summarizeComplaintAdvisory } from '../modules/ai/ai.service.js';

describe('Phase 9 Advisory AI Engine & Fallback Tests', () => {
  it('classifies complaints accurately across all 5 municipal domains', () => {
    expect(
      suggestCategoryDeterministic('Deep pothole on MG Road', 'Broken asphalt causing skids').categoryCode
    ).toBe('CAT_POTHOLE');

    expect(
      suggestCategoryDeterministic('Garbage overflow near market', 'Trash bin uncollected for 3 days').categoryCode
    ).toBe('CAT_GARBAGE');

    expect(
      suggestCategoryDeterministic('Burst water pipe', 'Drinking pipeline leakage flooding road').categoryCode
    ).toBe('CAT_WATER_LEAK');

    expect(
      suggestCategoryDeterministic('Streetlight blackout', 'Electric pole lamp broken and sparking wire').categoryCode
    ).toBe('CAT_STREETLIGHT');

    expect(
      suggestCategoryDeterministic('Traffic signal dead', 'Intersection red light failure causing gridlock').categoryCode
    ).toBe('CAT_TRAFFIC_SIGNAL');
  });

  it('recommends appropriate urgency levels based on hazard indicators', () => {
    expect(
      recommendPriorityDeterministic('Exposed live wire sparking', 'Near school zone crosswalk').priority
    ).toBe('URGENT');

    expect(
      recommendPriorityDeterministic('Burst water pipeline', 'Heavy flooding and manhole open').priority
    ).toBe('HIGH');

    expect(
      recommendPriorityDeterministic('Minor faded curb paint', 'Cosmetic repaint requested').priority
    ).toBe('LOW');

    expect(
      recommendPriorityDeterministic('Street garbage bin full', 'Needs scheduled pickup').priority
    ).toBe('MEDIUM');
  });

  it('detects nearby open duplicate complaints while ignoring distant or resolved ones', () => {
    const draft = {
      title: 'Deep pothole near metro exit',
      description: 'Large crater causing two-wheeler skids on MG road',
      latitude: 12.9752,
      longitude: 77.6083,
    };

    const candidates = [
      {
        id: 'c-near',
        complaintNumber: 'CP-2026-00042',
        title: 'Pothole near metro exit B',
        status: 'IN_PROGRESS',
        latitude: 12.9754, // ~22m away
        longitude: 77.6084,
      },
      {
        id: 'c-resolved',
        complaintNumber: 'CP-2026-00010',
        title: 'Pothole near metro exit',
        status: 'RESOLVED',
        latitude: 12.9752,
        longitude: 77.6083,
      },
      {
        id: 'c-far',
        complaintNumber: 'CP-2026-00099',
        title: 'Pothole near metro exit',
        status: 'SUBMITTED',
        latitude: 12.9900, // >1.6km away
        longitude: 77.6200,
      },
    ];

    const matches = detectDuplicatesSpatialText(draft, candidates, 150);
    expect(matches.length).toBe(1);
    expect(matches[0].complaintNumber).toBe('CP-2026-00042');
    expect(matches[0].distanceMeters).toBeLessThan(50);
  });

  it('produces advisory triage summaries and never blocks when LLM is unconfigured or failing', async () => {
    const detSum = summarizeComplaintDeterministic({
      complaintNumber: 'CP-2026-00042',
      title: 'Deep pothole near interchange',
      description: 'Multiple vehicles damaged due to sudden sinkhole.',
      status: 'SUBMITTED_FOR_VERIFICATION',
      priority: 'HIGH',
      departmentName: 'Roads & Infrastructure',
    });

    expect(detSum.summary).toContain('CP-2026-00042');
    expect(detSum.recommendedAction).toContain('Before/After evidence');

    const failingFetch: typeof fetch = async () => {
      throw new Error('LLM outage');
    };

    const draftResult = await analyzeComplaintDraft(
      {
        title: 'Live wire sparking near metro',
        description: 'Exposed electrical cable creating shock hazard',
        latitude: 12.9752,
        longitude: 77.6083,
      },
      {
        fetcher: failingFetch,
        overrideCandidates: [],
      }
    );

    expect(draftResult.advisoryOnly).toBe(true);
    expect(draftResult.mode).toBe('deterministic_fallback');
    expect(draftResult.categorySuggestion.categoryCode).toBe('CAT_STREETLIGHT');
    expect(draftResult.priorityRecommendation.priority).toBe('URGENT');

    const summaryRes = await summarizeComplaintAdvisory(
      {
        complaintNumber: 'CP-2026-00077',
        title: 'Water pipe burst',
        description: 'Main line leaking on 4th Cross.',
        status: 'SUBMITTED',
        priority: 'HIGH',
      },
      failingFetch
    );
    expect(summaryRes.advisoryOnly).toBe(true);
    expect(summaryRes.mode).toBe('deterministic_fallback');
  });
});
