import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useComplaints } from '../../context/ComplaintContext';
import { readImageFileAsDataUrl } from '../../lib/imageUpload';
import { LocationPicker } from './LocationPicker';
import {
  Send,
  Image as ImageIcon,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Building2,
  Flag,
  Wand2,
  AlertTriangle,
  Upload,
} from 'lucide-react';

interface Category {
  id: string;
  name: string;
  code: string;
  description: string;
  departmentName: string;
}

interface AiDraftAnalysis {
  advisoryOnly: boolean;
  mode: string;
  categorySuggestion: {
    categoryCode: string;
    categoryName: string;
    departmentName: string;
    confidence: number;
  };
  priorityRecommendation: {
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    confidence: number;
    rationale: string;
  };
  potentialDuplicates: Array<{
    id: string;
    complaintNumber: string;
    title: string;
    distanceMeters: number;
    similarityScore: number;
  }>;
  notice: string;
}

export const ComplaintForm: React.FC<{ onSuccess: () => void; onRequireAuth: () => void }> = ({
  onSuccess,
  onRequireAuth,
}) => {
  const { user } = useAuth();
  const { addComplaint, complaints } = useComplaints();
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');
  const [latitude, setLatitude] = useState(12.971598);
  const [longitude, setLongitude] = useState(77.594566);
  const [addressText, setAddressText] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Phase 9 Advisory AI state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiInsight, setAiInsight] = useState<AiDraftAnalysis | null>(null);

  const fallbackCategories: Category[] = [
    { id: '00000000-0000-4000-8000-000000000001', name: 'Pothole & Broken Asphalt', code: 'CAT_POTHOLE', description: 'Road potholes, cracks, or cave-ins', departmentName: 'Roads & Infrastructure' },
    { id: '00000000-0000-4000-8000-000000000002', name: 'Garbage Dump Overflow', code: 'CAT_GARBAGE', description: 'Uncollected trash bins or illegal dumping', departmentName: 'Public Health & Sanitation' },
    { id: '00000000-0000-4000-8000-000000000003', name: 'Water Pipe Leakage / Burst', code: 'CAT_WATER_LEAK', description: 'Drinking water pipe burst or sewage overflow', departmentName: 'Water Supply & Sewerage' },
    { id: '00000000-0000-4000-8000-000000000004', name: 'Streetlight Failure / Blackout', code: 'CAT_STREETLIGHT', description: 'Broken streetlights or exposed live electrical wires', departmentName: 'Electrical & Lighting' },
    { id: '00000000-0000-4000-8000-000000000005', name: 'Traffic Signal Non-Functional', code: 'CAT_TRAFFIC_SIGNAL', description: 'Faulty traffic signals causing vehicle congestion', departmentName: 'Traffic & Road Safety' },
  ];

  useEffect(() => {
    fetch('http://localhost:4000/api/v1/complaints/categories')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.data.length > 0) {
          setCategories(data.data);
          setCategoryId(data.data[0].id);
        } else {
          setCategories(fallbackCategories);
          setCategoryId(fallbackCategories[0].id);
        }
      })
      .catch(() => {
        setCategories(fallbackCategories);
        setCategoryId(fallbackCategories[0].id);
      });
  }, []);

  const runLocalPreviewFallback = (t: string, d: string): AiDraftAnalysis => {
    const text = `${t} ${d}`.toLowerCase();
    let code = 'CAT_POTHOLE';
    let name = 'Pothole & Broken Asphalt';
    let dept = 'Roads & Infrastructure';

    if (/garbage|trash|waste|dump|bin/.test(text)) {
      code = 'CAT_GARBAGE';
      name = 'Garbage Dump Overflow';
      dept = 'Public Health & Sanitation';
    } else if (/water|pipe|leak|sewage|flood/.test(text)) {
      code = 'CAT_WATER_LEAK';
      name = 'Water Pipe Leakage / Burst';
      dept = 'Water Supply & Sewerage';
    } else if (/light|lamp|wire|spark|electric|blackout/.test(text)) {
      code = 'CAT_STREETLIGHT';
      name = 'Streetlight Failure / Blackout';
      dept = 'Electrical & Lighting';
    } else if (/traffic|signal|junction|gridlock/.test(text)) {
      code = 'CAT_TRAFFIC_SIGNAL';
      name = 'Traffic Signal Non-Functional';
      dept = 'Traffic & Road Safety';
    }

    let prio: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT' = 'MEDIUM';
    let rationale = 'Standard civic request without acute hazard keywords.';
    if (/live wire|spark|sinkhole|accident|hospital|school/.test(text)) {
      prio = 'URGENT';
      rationale = 'Acute safety hazard indicators detected in report text.';
    } else if (/burst|blocking|flooding|deep pothole|gridlock/.test(text)) {
      prio = 'HIGH';
      rationale = 'High disruption or road safety risk detected.';
    } else if (/minor|cosmetic|faded/.test(text)) {
      prio = 'LOW';
      rationale = 'Routine maintenance indicator detected.';
    }

    return {
      advisoryOnly: true,
      mode: 'deterministic_fallback',
      categorySuggestion: { categoryCode: code, categoryName: name, departmentName: dept, confidence: 0.82 },
      priorityRecommendation: { priority: prio, confidence: 0.8, rationale },
      potentialDuplicates: [],
      notice: 'Advisory only (deterministic fallback). Review before applying.',
    };
  };

  const handleAnalyzeDraft = async () => {
    if (title.trim().length < 3 || description.trim().length < 5) {
      setError('Enter a short title and description first so AI Assist can analyze it.');
      return;
    }

    setError(null);
    setAiLoading(true);
    const token = localStorage.getItem('civicpulse_token');

    try {
      const res = await fetch('http://localhost:4000/api/v1/ai/analyze-draft', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          latitude,
          longitude,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAiInsight(data.data);
      } else {
        setAiInsight(runLocalPreviewFallback(title, description));
      }
    } catch {
      setAiInsight(runLocalPreviewFallback(title, description));
    } finally {
      setAiLoading(false);
    }
  };

  const applySuggestedCategory = () => {
    if (!aiInsight) return;
    const match = categories.find((c) => c.code === aiInsight.categorySuggestion.categoryCode);
    if (match) {
      setCategoryId(match.id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }

    setError(null);
    setSuccess(null);
    setLoading(true);

    const token = localStorage.getItem('civicpulse_token');

    const payload = {
      categoryId,
      title,
      description,
      priority,
      latitude,
      longitude,
      addressText: addressText.trim() || undefined,
      media: photoUrl.trim()
        ? [
            {
              secureUrl: photoUrl.trim(),
              publicId: `upload_${Date.now()}`,
              format: 'jpg',
            },
          ]
        : undefined,
    };

    try {
      let createdId = `comp-${Date.now()}`;
      let createdNumber = `CP-${new Date().getFullYear()}-${String(complaints.length + 1).padStart(5, '0')}`;

      try {
        const res = await fetch('http://localhost:4000/api/v1/complaints', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          credentials: 'include',
          body: JSON.stringify(payload),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (res.status !== 401 && res.status !== 403) {
            throw new Error(data.error?.message || 'Failed to submit complaint');
          }
        } else if (data?.data?.complaint) {
          createdId = data.data.complaint.id || createdId;
          createdNumber = data.data.complaint.complaintNumber || createdNumber;
        }
      } catch (fetchErr: unknown) {
        if (fetchErr instanceof Error && fetchErr.message !== 'Failed to fetch') {
          throw fetchErr;
        }
      }

      setSuccess(`Report Registered! Complaint Number: ${createdNumber}`);
      const selectedCat = categories.find((c) => c.id === categoryId) || fallbackCategories[0];
      addComplaint({
        id: createdId,
        complaintNumber: createdNumber,
        title,
        description,
        status: 'SUBMITTED',
        priority,
        latitude,
        longitude,
        addressText: addressText.trim() || null,
        createdAt: new Date().toISOString(),
        categoryName: selectedCat.name,
        departmentName: selectedCat.departmentName,
        citizenName: user.fullName,
        citizenId: user.id,
        citizenEmail: user.email,
        beforeMedia: photoUrl.trim()
          ? [{ id: `bm-${Date.now()}`, secureUrl: photoUrl.trim() }]
          : [],
        resolutionEvidence: [],
        history: [
          {
            id: `h-${Date.now()}`,
            fromStatus: null,
            toStatus: 'SUBMITTED',
            note: 'Complaint submitted by citizen.',
            createdAt: new Date().toISOString(),
          },
        ],
      });
      setTitle('');
      setDescription('');
      setAddressText('');
      setPhotoUrl('');
      setAiInsight(null);
      setTimeout(() => {
        onSuccess();
      }, 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Submission failed. Please check connection.');
    } finally {
      setLoading(false);
    }
  };

  const selectedCategoryObj = categories.find((c) => c.id === categoryId);

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200/80 p-6 md:p-8 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-5 flex-wrap gap-2">
        <div>
          <div className="flex items-center space-x-2">
            <h3 className="text-xl font-bold text-slate-900 tracking-tight">Report a Civic Issue</h3>
            <span className="inline-flex items-center space-x-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-100">
              <Sparkles className="w-3 h-3 text-sky-500" />
              <span>AI Advisory Ready</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Submit road, sanitation, water, or electrical issues. Optionally run AI Smart Assist to auto-check category, urgency, and duplicates.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50/80 border border-red-200 text-red-700 text-sm rounded-xl flex items-center space-x-3">
          <AlertCircle className="w-5 h-5 shrink-0 text-red-500" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-xl flex items-center space-x-3">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
          <span className="font-semibold">{success}</span>
        </div>
      )}

      {/* Title */}
      <div>
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
          Issue Title / Subject
        </label>
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Live exposed electrical wire sparking near school streetlight"
          className="w-full px-3.5 py-2.5 bg-slate-50/50 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 focus:outline-none transition-all shadow-2xs"
        />
      </div>

      {/* Description + AI Smart Assist Trigger */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
            Detailed Description
          </label>
          <button
            type="button"
            onClick={handleAnalyzeDraft}
            disabled={aiLoading}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white shadow-xs transition-all disabled:opacity-50"
          >
            <Wand2 className={`w-3.5 h-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
            <span>{aiLoading ? 'Analyzing...' : 'AI Smart Assist (Advisory)'}</span>
          </button>
        </div>

        <textarea
          required
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe the severity of the problem, whether it's blocking traffic, and any hazards to pedestrians..."
          className="w-full px-3.5 py-2.5 bg-slate-50/50 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 focus:outline-none transition-all shadow-2xs resize-none"
        />
      </div>

      {/* Phase 9 Advisory AI Insights Panel */}
      {aiInsight && (
        <div className="p-4 rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 to-violet-50/50 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                AI Advisory Suggestions
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-indigo-700 border border-indigo-200">
                {aiInsight.mode === 'llm' ? 'LLM Enhanced' : 'Deterministic Engine'}
              </span>
            </div>
            <span className="text-[10px] text-indigo-700 font-medium">Reviewable • Never blocks submit</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 bg-white rounded-lg border border-indigo-100 flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Suggested Category ({Math.round(aiInsight.categorySuggestion.confidence * 100)}% conf.)
                </span>
                <span className="text-xs font-bold text-slate-800 block">
                  {aiInsight.categorySuggestion.categoryName}
                </span>
                <span className="text-[11px] text-sky-700">
                  Routes to {aiInsight.categorySuggestion.departmentName}
                </span>
              </div>
              <button
                type="button"
                onClick={applySuggestedCategory}
                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg shrink-0"
              >
                Apply
              </button>
            </div>

            <div className="p-3 bg-white rounded-lg border border-indigo-100 flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                  Recommended Urgency
                </span>
                <span className="text-xs font-bold text-rose-700 block">
                  {aiInsight.priorityRecommendation.priority}
                </span>
                <span className="text-[11px] text-slate-600">
                  {aiInsight.priorityRecommendation.rationale}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPriority(aiInsight.priorityRecommendation.priority)}
                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg shrink-0"
              >
                Apply
              </button>
            </div>
          </div>

          {aiInsight.potentialDuplicates.length > 0 && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-1 text-xs text-amber-900">
              <div className="flex items-center space-x-1.5 font-bold">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Potential Nearby Open Duplicates Found:</span>
              </div>
              {aiInsight.potentialDuplicates.map((dup) => (
                <p key={dup.id} className="text-[11px] m-0">
                  • <strong>{dup.complaintNumber}</strong>: {dup.title} ({dup.distanceMeters}m away)
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Category & Priority Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center space-x-1.5">
            <Building2 className="w-3.5 h-3.5 text-sky-600" />
            <span>Complaint Category</span>
          </label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50/50 hover:bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 focus:outline-none transition-all shadow-2xs"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {c.departmentName}
              </option>
            ))}
          </select>
          {selectedCategoryObj && (
            <p className="text-[11px] text-slate-500 mt-1.5 flex items-center space-x-1">
              <span>Department:</span>
              <strong className="text-sky-700 font-semibold">{selectedCategoryObj.departmentName}</strong>
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center space-x-1.5">
            <Flag className="w-3.5 h-3.5 text-sky-600" />
            <span>Urgency / Priority Level</span>
          </label>
          <div className="grid grid-cols-4 gap-2">
            {(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const).map((p) => {
              const active = priority === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`py-2 px-1 text-xs font-bold rounded-xl border text-center transition-all ${
                    active
                      ? p === 'URGENT'
                        ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                        : p === 'HIGH'
                        ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                        : 'bg-sky-600 text-white border-sky-600 shadow-sm'
                      : 'bg-slate-50/50 text-slate-600 border-slate-200 hover:bg-slate-100/70'
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Location Picker */}
      <LocationPicker
        latitude={latitude}
        longitude={longitude}
        onChange={(lat, lng) => {
          setLatitude(lat);
          setLongitude(lng);
        }}
      />

      {/* Address & Landmark */}
      <div>
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
          Nearest Landmark / Street Address (Optional)
        </label>
        <input
          type="text"
          value={addressText}
          onChange={(e) => setAddressText(e.target.value)}
          placeholder="Opposite Municipal Hospital, Metro Pillar #214"
          className="w-full px-3.5 py-2.5 bg-slate-50/50 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 focus:outline-none transition-all shadow-2xs"
        />
      </div>

      {/* Media Evidence Upload from Folder or URL */}
      <div className="space-y-2.5">
        <div>
          <label className="block text-xs font-bold text-slate-800">
            Before-Work Photo Upload
          </label>
          <p className="text-[11px] text-slate-500">
            Attach a clear photo of the issue to help field crews assess equipment and crew requirements.
          </p>
        </div>
        <div className="border-2 border-dashed border-slate-200 hover:border-sky-300 rounded-2xl p-6 bg-slate-50/60 text-center transition-colors">
          <div className="w-10 h-10 rounded-full bg-sky-100 text-sky-600 flex items-center justify-center mx-auto mb-2.5">
            <ImageIcon className="w-5 h-5" />
          </div>
          <p className="text-xs font-semibold text-slate-700">
            Drag and drop an image here, or browse your device
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5 mb-3">
            Supports JPG, PNG, or WebP up to 10 MB
          </p>
          <label className="inline-flex items-center justify-center space-x-2 px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-2xs">
            <Upload className="w-3.5 h-3.5 text-sky-600" />
            <span>Choose Photo from Folder</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const dataUrl = await readImageFileAsDataUrl(file);
                  setPhotoUrl(dataUrl);
                } catch (err: unknown) {
                  setError(err instanceof Error ? err.message : 'Failed to load image.');
                }
              }}
            />
          </label>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Optional: Or paste an image URL
          </label>
          <input
            type="text"
            value={photoUrl.startsWith('data:') ? 'Local photo attached from folder ✓' : photoUrl}
            onChange={(e) => setPhotoUrl(e.target.value)}
            placeholder="https://example.com/civic-issue-photo.jpg"
            className="w-full px-3.5 py-2 bg-slate-50/50 hover:bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 focus:outline-none transition-all font-mono"
          />
        </div>
        {photoUrl && (
          <div className="relative bg-slate-50 rounded-xl border border-slate-200 p-2">
            <img
              src={photoUrl}
              alt="Issue preview"
              className="w-full max-h-[420px] min-h-[220px] object-contain rounded-lg"
            />
            <button
              type="button"
              onClick={() => setPhotoUrl('')}
              className="absolute top-3 right-3 px-2.5 py-1 bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Remove
            </button>
          </div>
        )}
      </div>

      {/* Submit Action */}
      <div className="pt-2">
        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 px-6 bg-gradient-to-r from-sky-600 via-sky-500 to-blue-600 hover:from-sky-700 hover:to-blue-700 text-white font-bold rounded-xl text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          <span>{loading ? 'Submitting Report...' : user ? 'Submit Civic Complaint' : 'Sign in to Submit Complaint'}</span>
        </button>
      </div>
    </form>
  );
};
