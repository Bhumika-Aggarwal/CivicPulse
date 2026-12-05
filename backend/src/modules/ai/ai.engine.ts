import { haversineDistanceMeters } from '../tracking/tracking.utils.js';

export type CategoryCode =
  | 'CAT_POTHOLE'
  | 'CAT_GARBAGE'
  | 'CAT_WATER_LEAK'
  | 'CAT_STREETLIGHT'
  | 'CAT_TRAFFIC_SIGNAL';

export type PriorityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface CategorySuggestion {
  categoryCode: CategoryCode;
  categoryName: string;
  departmentName: string;
  confidence: number;
  matchedSignals: string[];
}

export interface PriorityRecommendation {
  priority: PriorityLevel;
  confidence: number;
  rationale: string;
  detectedRiskFactors: string[];
}

export interface DuplicateCandidate {
  id: string;
  complaintNumber: string;
  title: string;
  status: string;
  latitude: number;
  longitude: number;
}

export interface DuplicateMatch {
  id: string;
  complaintNumber: string;
  title: string;
  status: string;
  distanceMeters: number;
  similarityScore: number;
  reason: string;
}

const CATEGORY_RULES: Array<{
  code: CategoryCode;
  name: string;
  department: string;
  keywords: Array<{ term: string; weight: number }>;
}> = [
  {
    code: 'CAT_POTHOLE',
    name: 'Pothole & Road Damage',
    department: 'Roads & Infrastructure',
    keywords: [
      { term: 'pothole', weight: 3 },
      { term: 'asphalt', weight: 2.5 },
      { term: 'sinkhole', weight: 3 },
      { term: 'crater', weight: 2.5 },
      { term: 'road', weight: 1.5 },
      { term: 'pavement', weight: 2 },
      { term: 'footpath', weight: 2 },
      { term: 'cave-in', weight: 3 },
      { term: 'tar', weight: 1.5 },
      { term: 'skid', weight: 1.5 },
    ],
  },
  {
    code: 'CAT_GARBAGE',
    name: 'Garbage Dump Overflow',
    department: 'Public Health & Sanitation',
    keywords: [
      { term: 'garbage', weight: 3 },
      { term: 'trash', weight: 3 },
      { term: 'waste', weight: 2.5 },
      { term: 'dump', weight: 2.5 },
      { term: 'bin', weight: 2 },
      { term: 'litter', weight: 2 },
      { term: 'odor', weight: 1.8 },
      { term: 'smell', weight: 1.5 },
      { term: 'stray', weight: 1.2 },
      { term: 'sanitation', weight: 2.5 },
      { term: 'drain', weight: 1.5 },
    ],
  },
  {
    code: 'CAT_WATER_LEAK',
    name: 'Water Pipe Leakage',
    department: 'Water Supply & Sewerage',
    keywords: [
      { term: 'water', weight: 2.2 },
      { term: 'pipe', weight: 2.5 },
      { term: 'leak', weight: 2.8 },
      { term: 'leakage', weight: 3 },
      { term: 'burst', weight: 2.8 },
      { term: 'sewage', weight: 3 },
      { term: 'flooding', weight: 2.5 },
      { term: 'waterlogging', weight: 2.5 },
      { term: 'manhole', weight: 2.2 },
      { term: 'pipeline', weight: 3 },
    ],
  },
  {
    code: 'CAT_STREETLIGHT',
    name: 'Streetlight Failure',
    department: 'Electrical & Lighting',
    keywords: [
      { term: 'streetlight', weight: 3.5 },
      { term: 'street light', weight: 3.5 },
      { term: 'lamp', weight: 2.5 },
      { term: 'pole', weight: 2 },
      { term: 'dark', weight: 1.8 },
      { term: 'blackout', weight: 2.5 },
      { term: 'wire', weight: 2.5 },
      { term: 'cable', weight: 2.2 },
      { term: 'spark', weight: 3 },
      { term: 'electric', weight: 2.5 },
      { term: 'transformer', weight: 3 },
    ],
  },
  {
    code: 'CAT_TRAFFIC_SIGNAL',
    name: 'Traffic Signal Non-Functional',
    department: 'Traffic & Road Safety',
    keywords: [
      { term: 'traffic', weight: 2.5 },
      { term: 'signal', weight: 3 },
      { term: 'junction', weight: 2 },
      { term: 'intersection', weight: 2.2 },
      { term: 'gridlock', weight: 2.8 },
      { term: 'congestion', weight: 2.2 },
      { term: 'red light', weight: 3 },
      { term: 'crosswalk', weight: 2 },
      { term: 'zebra crossing', weight: 2 },
    ],
  },
];

const STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'to', 'for', 'of', 'and', 'or',
  'with', 'near', 'by', 'from', 'this', 'that', 'it', 'due', 'very', 'has', 'have', 'been',
]);

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return new Set(words);
}

/**
 * Deterministic keyword-weighted category predictor.
 */
export function suggestCategoryDeterministic(title: string, description: string): CategorySuggestion {
  const combined = `${title} ${description}`.toLowerCase();

  let bestRule = CATEGORY_RULES[0];
  let bestScore = 0;
  let bestMatches: string[] = [];

  for (const rule of CATEGORY_RULES) {
    let score = 0;
    const matches: string[] = [];
    for (const kw of rule.keywords) {
      if (combined.includes(kw.term)) {
        score += kw.weight;
        matches.push(kw.term);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestRule = rule;
      bestMatches = matches;
    }
  }

  const confidence =
    bestScore === 0 ? 0.35 : Number(Math.min(0.95, 0.52 + bestScore * 0.06).toFixed(2));

  return {
    categoryCode: bestRule.code,
    categoryName: bestRule.name,
    departmentName: bestRule.department,
    confidence,
    matchedSignals: bestMatches.length > 0 ? bestMatches : ['default-fallback'],
  };
}

/**
 * Deterministic hazard/urgency scorer for complaint priority recommendation.
 */
export function recommendPriorityDeterministic(
  title: string,
  description: string
): PriorityRecommendation {
  const text = `${title} ${description}`.toLowerCase();

  const urgentTriggers = [
    'live wire', 'exposed wire', 'electrocution', 'sparking', 'sinkhole', 'cave-in',
    'severe flooding', 'hospital', 'school zone', 'accident', 'injury', 'collapsed', 'fire',
  ];
  const highTriggers = [
    'deep pothole', 'burst', 'blocking traffic', 'gridlock', 'dark street', 'manhole open',
    'sewage overflow', 'blackout', 'hazard', 'dangerous', 'two-wheeler skid', 'flooding',
  ];
  const lowTriggers = ['minor', 'faded', 'cosmetic', 'paint', 'small crack', 'routine'];

  const urgentHits = urgentTriggers.filter((t) => text.includes(t));
  if (urgentHits.length > 0) {
    return {
      priority: 'URGENT',
      confidence: 0.9,
      rationale: `Immediate safety hazard indicators detected (${urgentHits.join(', ')}).`,
      detectedRiskFactors: urgentHits,
    };
  }

  const highHits = highTriggers.filter((t) => text.includes(t));
  if (highHits.length > 0) {
    return {
      priority: 'HIGH',
      confidence: 0.82,
      rationale: `Significant disruption or public risk indicators detected (${highHits.join(', ')}).`,
      detectedRiskFactors: highHits,
    };
  }

  const lowHits = lowTriggers.filter((t) => text.includes(t));
  if (lowHits.length > 0) {
    return {
      priority: 'LOW',
      confidence: 0.75,
      rationale: `Low-severity or routine maintenance indicators detected (${lowHits.join(', ')}).`,
      detectedRiskFactors: lowHits,
    };
  }

  return {
    priority: 'MEDIUM',
    confidence: 0.65,
    rationale: 'Standard municipal service request without acute hazard keywords.',
    detectedRiskFactors: [],
  };
}

/**
 * Spatial (Haversine <= radiusMeters) + Jaccard text similarity duplicate detector.
 */
export function detectDuplicatesSpatialText(
  draft: { title: string; description: string; latitude: number; longitude: number },
  candidates: DuplicateCandidate[],
  maxRadiusMeters = 150
): DuplicateMatch[] {
  const draftTokens = tokenize(`${draft.title} ${draft.description}`);
  const matches: DuplicateMatch[] = [];

  for (const cand of candidates) {
    if (['RESOLVED', 'CANCELLED', 'REJECTED'].includes(cand.status)) continue;

    const distance = Math.round(
      haversineDistanceMeters(draft.latitude, draft.longitude, cand.latitude, cand.longitude)
    );
    if (distance > maxRadiusMeters) continue;

    const candTokens = tokenize(cand.title);
    let intersection = 0;
    for (const t of draftTokens) {
      if (candTokens.has(t)) intersection += 1;
    }
    const union = new Set([...draftTokens, ...candTokens]).size || 1;
    const jaccard = intersection / union;

    // Flag if text overlaps meaningfully OR extremely close (<40m)
    if (jaccard >= 0.2 || distance <= 40) {
      const similarityScore = Number(
        Math.min(0.99, jaccard * 0.7 + (1 - distance / maxRadiusMeters) * 0.3).toFixed(2)
      );
      matches.push({
        id: cand.id,
        complaintNumber: cand.complaintNumber,
        title: cand.title,
        status: cand.status,
        distanceMeters: distance,
        similarityScore,
        reason: `${distance}m away with ${Math.round(jaccard * 100)}% keyword match`,
      });
    }
  }

  return matches.sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 3);
}

/**
 * Deterministic operational triage summary for supervisors.
 */
export function summarizeComplaintDeterministic(input: {
  complaintNumber: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  departmentName?: string;
  createdAt?: string;
}): {
  summary: string;
  recommendedAction: string;
} {
  const recPriority = recommendPriorityDeterministic(input.title, input.description);
  const dept = input.departmentName || 'responsible municipal department';
  const cleanDesc = input.description.trim().slice(0, 140);
  const ellipsis = input.description.trim().length > 140 ? '...' : '';

  let ageNote = '';
  if (input.createdAt) {
    const hours = Math.max(0, Math.round((Date.now() - Date.parse(input.createdAt)) / 3600000));
    if (Number.isFinite(hours)) {
      ageNote = hours >= 48 ? ` Open for ${hours}h (SLA overdue check advised).` : ` Logged ${hours}h ago.`;
    }
  }

  const actionMap: Record<string, string> = {
    SUBMITTED: `Dispatch an available field worker from ${dept}.`,
    REOPENED: `Review reopen reason and assign corrective inspection crew.`,
    ASSIGNED: `Follow up with assigned field worker for acceptance and dispatch.`,
    IN_PROGRESS: `Monitor active repair progress and await completion evidence.`,
    SUBMITTED_FOR_VERIFICATION: `Inspect Before/After evidence photos to Approve or Reject closure.`,
    RESOLVED: `Closed; retain audit trail.`,
  };

  return {
    summary: `[${input.complaintNumber}] ${input.title} (${dept}, Priority: ${input.priority}, AI Suggested: ${recPriority.priority}). Details: "${cleanDesc}${ellipsis}".${ageNote}`,
    recommendedAction: actionMap[input.status] || `Review current status (${input.status}).`,
  };
}
