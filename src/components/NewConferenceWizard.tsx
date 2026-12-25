import { useState } from 'react';
import confetti from 'canvas-confetti';
import { ArrowLeft, ArrowRight, Check, Plus, Pencil, Trash2, Loader2 } from 'lucide-react';
import {
  validateQuestionnaireStep,
  type QuestionnaireDraft,
  type MunRole,
  type WorkspaceDensity,
} from '../utils/munLogic';

interface NewConferenceWizardProps {
  defaultDisplayName: string;
  onCancel: () => void;
  onSubmit: (draft: QuestionnaireDraft) => Promise<void>;
}

const ACCENT_PALETTE = [
  { name: 'Debatably Cobalt', hex: '#2D72D2' },
  { name: 'Diplomat Teal', hex: '#0F766E' },
  { name: 'Chamber Plum', hex: '#6D28D9' },
  { name: 'Gavel Amber', hex: '#B45309' },
  { name: 'Council Crimson', hex: '#BE123C' },
];

export function NewConferenceWizard({ defaultDisplayName, onCancel, onSubmit }: NewConferenceWizardProps) {
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [countryInput, setCountryInput] = useState('');
  const [editingCountryIdx, setEditingCountryIdx] = useState<number | null>(null);
  const [editingCountryVal, setEditingCountryVal] = useState('');

  const [draft, setDraft] = useState<QuestionnaireDraft>({
    name: '',
    role: '',
    committeeName: '',
    countryOrPerson: '',
    delegateName: defaultDisplayName || '',
    ocPosition: '',
    ocTeam: '',
    countries: ['France', 'Brazil', 'Japan', 'Kenya'],
    notes: '',
    accentColor: '#2D72D2',
    density: 'comfortable',
    displayName: defaultDisplayName || '',
    motto: '',
    conferenceDate: new Date().toISOString().slice(0, 10),
    initialTaskTitle: 'Venue logistics',
  });

  const updateField = <K extends keyof QuestionnaireDraft>(key: K, value: QuestionnaireDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (error) setError(null);
  };

  const handleNext = () => {
    const err = validateQuestionnaireStep(step, draft);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep((s) => Math.min(5, s + 1));
  };

  const handleBack = () => {
    setError(null);
    if (step === 1) {
      onCancel();
      return;
    }
    setStep((s) => Math.max(1, s - 1));
  };

  const handleAddCountry = () => {
    const clean = countryInput.trim();
    if (!clean) return;
    if (draft.countries.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setError(`"${clean}" is already in the committee matrix.`);
      return;
    }
    updateField('countries', [...draft.countries, clean]);
    setCountryInput('');
  };

  const handleSaveCountryEdit = (idx: number) => {
    const clean = editingCountryVal.trim();
    if (!clean) return;
    const next = [...draft.countries];
    next[idx] = clean;
    updateField('countries', next);
    setEditingCountryIdx(null);
    setEditingCountryVal('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateQuestionnaireStep(5, draft);
    if (err) {
      setError(err);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(draft);
      try {
        confetti({
          particleCount: 70,
          spread: 65,
          origin: { y: 0.65 },
          colors: [draft.accentColor, '#2D72D2', '#231F35', '#FFFFFF'],
        });
      } catch {
        // Confetti optional in headless environments
      }
    } catch (submitErr) {
      setError(submitErr instanceof Error ? submitErr.message : 'Could not save this conference. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-2xl rounded-[20px] bg-[#FAF7FC] border border-[#DDD6E8] p-6 sm:p-10 shadow-sm">
        {/* Progress bar */}
        <div className="flex items-center justify-between gap-4 mb-6">
          <span className="text-[15px] font-semibold text-[#2D72D2] tabular-nums">
            {step} of 5
          </span>
          <div className="flex-1 h-2 rounded-full bg-[#E1E5EC] overflow-hidden" aria-hidden="true">
            <div
              className="h-full rounded-full bg-[#2D72D2] transition-all duration-300"
              style={{ width: `${(step / 5) * 100}%` }}
            />
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-sm font-medium text-[#514B6B] hover:text-[#231F35] whitespace-nowrap"
          >
            Cancel
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          {/* Step 1: Conference Name */}
          {step === 1 && (
            <div key="q1" className="reveal-up space-y-5">
              <div>
                <h1 className="text-3xl font-bold text-[#231F35]">What’s the conference called?</h1>
                <p className="mt-1.5 text-[16px] text-[#514B6B]">
                  Give it the name on your placard or schedule so it’s easy to find in your workspace.
                </p>
              </div>
              <div>
                <label htmlFor="q1-name" className="block text-sm font-semibold text-[#231F35] mb-2">
                  Conference name
                </label>
                <input
                  id="q1-name"
                  type="text"
                  value={draft.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="e.g., Yale MUN LIII or Oakridge Fall Scrimmage"
                  autoFocus
                  className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-3 text-[16px] text-[#231F35]"
                />
              </div>
              <div>
                <label htmlFor="q1-date" className="block text-sm font-semibold text-[#231F35] mb-2">
                  Conference date (optional)
                </label>
                <input
                  id="q1-date"
                  type="date"
                  value={draft.conferenceDate}
                  onChange={(e) => updateField('conferenceDate', e.target.value)}
                  className="w-full sm:w-64 rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-3 text-[16px] text-[#231F35]"
                />
              </div>
            </div>
          )}

          {/* Step 2: Who are you this time? */}
          {step === 2 && (
            <div key="q2" className="reveal-up space-y-5">
              <div>
                <h1 className="text-3xl font-bold text-[#231F35]">Who are you this time?</h1>
                <p className="mt-1.5 text-[16px] text-[#514B6B]">
                  This sets your room layout and tells your Debatably assistant which seat you’re in.
                </p>
              </div>
              <div className="grid sm:grid-cols-3 gap-4" role="radiogroup" aria-label="Conference role">
                {(
                  [
                    {
                      id: 'delegate' as MunRole,
                      title: 'Delegate',
                      desc: 'Represent a country or character, write papers, and build blocs.',
                    },
                    {
                      id: 'oc' as MunRole,
                      title: 'OC Member',
                      desc: 'Run logistics, crisis backroom, or secretariat operations.',
                    },
                    {
                      id: 'chair' as MunRole,
                      title: 'Chair',
                      desc: 'Moderate debate, manage the country list, and write rulings.',
                    },
                  ]
                ).map((item) => {
                  const selected = draft.role === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => updateField('role', item.id)}
                      className={`text-left rounded-[18px] p-5 border transition-all ${
                        selected
                          ? 'bg-white border-[#2D72D2] ring-2 ring-[#2D72D2]/20 shadow-sm'
                          : 'bg-white/70 border-[#DDD6E8] hover:border-[#94A3B8]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-bold text-lg text-[#231F35]">{item.title}</span>
                        {selected && (
                          <span className="w-6 h-6 rounded-full bg-[#2D72D2] text-white flex items-center justify-center">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <p className="text-[15px] text-[#514B6B]">{item.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 3: Branched Role Portfolio */}
          {step === 3 && (
            <div key="q3" className="reveal-up space-y-5">
              {draft.role === 'delegate' && (
                <>
                  <div>
                    <h1 className="text-3xl font-bold text-[#231F35]">Set your delegate placard</h1>
                    <p className="mt-1.5 text-[16px] text-[#514B6B]">
                      Your assistant uses these details to tailor every position paper and resolution clause.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="q3-committee" className="block text-sm font-semibold text-[#231F35] mb-1.5">
                      Committee name
                    </label>
                    <input
                      id="q3-committee"
                      type="text"
                      value={draft.committeeName}
                      onChange={(e) => updateField('committeeName', e.target.value)}
                      placeholder="e.g., DISEC, UNSC, ECOSOC"
                      className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-3 text-[16px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="q3-country" className="block text-sm font-semibold text-[#231F35] mb-1.5">
                      Country or person you represent
                    </label>
                    <input
                      id="q3-country"
                      type="text"
                      value={draft.countryOrPerson}
                      onChange={(e) => updateField('countryOrPerson', e.target.value)}
                      placeholder="e.g., Kingdom of Norway or Minister of Defense"
                      className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-3 text-[16px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="q3-delname" className="block text-sm font-semibold text-[#231F35] mb-1.5">
                      Your name
                    </label>
                    <input
                      id="q3-delname"
                      type="text"
                      value={draft.delegateName}
                      onChange={(e) => updateField('delegateName', e.target.value)}
                      placeholder="Your name"
                      className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-3 text-[16px]"
                    />
                  </div>
                </>
              )}

              {draft.role === 'oc' && (
                <>
                  <div>
                    <h1 className="text-3xl font-bold text-[#231F35]">Your Organizing Committee seat</h1>
                    <p className="mt-1.5 text-[16px] text-[#514B6B]">
                      Let’s wire up your secretariat role and optionally create your first task workspace.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="q3-ocpos" className="block text-sm font-semibold text-[#231F35] mb-1.5">
                      Position on the committee
                    </label>
                    <input
                      id="q3-ocpos"
                      type="text"
                      value={draft.ocPosition}
                      onChange={(e) => updateField('ocPosition', e.target.value)}
                      placeholder="e.g., Under-Secretary-General of Operations"
                      className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-3 text-[16px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="q3-octeam" className="block text-sm font-semibold text-[#231F35] mb-1.5">
                      Team you lead or belong to
                    </label>
                    <input
                      id="q3-octeam"
                      type="text"
                      value={draft.ocTeam}
                      onChange={(e) => updateField('ocTeam', e.target.value)}
                      placeholder="e.g., Crisis Backroom, Delegate Affairs, Venue Ops"
                      className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-3 text-[16px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="q3-octask" className="block text-sm font-semibold text-[#231F35] mb-1.5">
                      Starter task workspace (optional)
                    </label>
                    <input
                      id="q3-octask"
                      type="text"
                      value={draft.initialTaskTitle}
                      onChange={(e) => updateField('initialTaskTitle', e.target.value)}
                      placeholder="e.g., Crisis Backroom or Venue logistics"
                      className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-3 text-[16px]"
                    />
                  </div>
                </>
              )}

              {draft.role === 'chair' && (
                <>
                  <div>
                    <h1 className="text-3xl font-bold text-[#231F35]">Set up your dais & country list</h1>
                    <p className="mt-1.5 text-[16px] text-[#514B6B]">
                      Add or edit the delegations in your room. You can update this anytime inside the workspace.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="q3-chaircom" className="block text-sm font-semibold text-[#231F35] mb-1.5">
                      Committee name
                    </label>
                    <input
                      id="q3-chaircom"
                      type="text"
                      value={draft.committeeName}
                      onChange={(e) => updateField('committeeName', e.target.value)}
                      placeholder="e.g., Security Council"
                      className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-3 text-[16px]"
                    />
                  </div>

                  <div className="rounded-[16px] bg-white border border-[#DDD6E8] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#231F35]">
                        Countries in committee ({draft.countries.length})
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        aria-label="Add country to committee"
                        value={countryInput}
                        onChange={(e) => setCountryInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCountry();
                          }
                        }}
                        placeholder="Add country (e.g., Germany)"
                        className="flex-1 rounded-[12px] border border-[#D4CCE2] bg-[#FAF7FC] px-3.5 py-2 text-[15px]"
                      />
                      <button
                        type="button"
                        onClick={handleAddCountry}
                        className="rounded-full bg-[#231F35] text-white px-4 py-2 text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add</span>
                      </button>
                    </div>

                    <ul className="max-h-48 overflow-y-auto divide-y divide-[#F3EEF8]">
                      {draft.countries.map((country, idx) => (
                        <li key={`${country}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                          {editingCountryIdx === idx ? (
                            <div className="flex items-center gap-2 flex-1">
                              <input
                                type="text"
                                aria-label="Edit country name"
                                value={editingCountryVal}
                                onChange={(e) => setEditingCountryVal(e.target.value)}
                                className="flex-1 rounded-lg border border-[#2D72D2] px-2.5 py-1 text-[15px]"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveCountryEdit(idx)}
                                className="text-sm font-semibold text-[#2D72D2] px-2"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="text-[15px] text-[#231F35] font-medium">{country}</span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label={`Edit ${country}`}
                                  onClick={() => {
                                    setEditingCountryIdx(idx);
                                    setEditingCountryVal(country);
                                  }}
                                  className="p-1.5 text-[#514B6B] hover:text-[#231F35] rounded-lg"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Remove ${country}`}
                                  onClick={() =>
                                    updateField(
                                      'countries',
                                      draft.countries.filter((_, i) => i !== idx)
                                    )
                                  }
                                  className="p-1.5 text-[#514B6B] hover:text-[#B91C1C] rounded-lg"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Step 4: Anything else we should know? */}
          {step === 4 && (
            <div key="q4" className="reveal-up space-y-5">
              <div>
                <h1 className="text-3xl font-bold text-[#231F35]">Anything else we should know?</h1>
                <p className="mt-1.5 text-[16px] text-[#514B6B]">
                  Drop topic agendas, procedural rules (UNA-USA vs THIMUN), bloc allies, or deadline reminders.
                </p>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="q4-notes" className="text-sm font-semibold text-[#231F35]">
                    Committee context & goals (optional)
                  </label>
                  <span className="text-sm text-[#514B6B] tabular-nums">
                    {draft.notes.length} / 1000 characters
                  </span>
                </div>
                <textarea
                  id="q4-notes"
                  rows={5}
                  maxLength={1000}
                  value={draft.notes}
                  onChange={(e) => updateField('notes', e.target.value)}
                  placeholder="Example: Topic A is Autonomous Lethal Weapons. Our bloc is pushing for verifiable export registries."
                  className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-3 text-[16px] text-[#231F35]"
                />
              </div>
            </div>
          )}

          {/* Step 5: Make it yours */}
          {step === 5 && (
            <div key="q5" className="reveal-up space-y-6">
              <div>
                <h1 className="text-3xl font-bold text-[#231F35]">Make it yours.</h1>
                <p className="mt-1.5 text-[16px] text-[#514B6B]">
                  Pick a workspace accent, layout density, and an optional motto for your room header.
                </p>
              </div>

              <div>
                <span className="block text-sm font-semibold text-[#231F35] mb-2.5">Accent color</span>
                <div className="flex flex-wrap gap-3">
                  {ACCENT_PALETTE.map((swatch) => {
                    const active = draft.accentColor === swatch.hex;
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => updateField('accentColor', swatch.hex)}
                        aria-label={`Select ${swatch.name}`}
                        aria-pressed={active}
                        className={`flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium transition-all ${
                          active
                            ? 'bg-white border-[#231F35] ring-2 ring-[#2D72D2]/30'
                            : 'bg-white/70 border-[#DDD6E8] hover:bg-white'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        <span className="text-[#231F35]">{swatch.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-sm font-semibold text-[#231F35] mb-2.5">Layout density</span>
                <div className="grid grid-cols-2 gap-3">
                  {(['comfortable', 'compact'] as WorkspaceDensity[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => updateField('density', d)}
                      aria-pressed={draft.density === d}
                      className={`rounded-[14px] border p-3.5 text-left transition-all ${
                        draft.density === d
                          ? 'bg-white border-[#2D72D2] ring-2 ring-[#2D72D2]/20'
                          : 'bg-white/70 border-[#DDD6E8]'
                      }`}
                    >
                      <div className="font-semibold text-[#231F35] capitalize">{d}</div>
                      <div className="text-sm text-[#514B6B]">
                        {d === 'comfortable' ? 'Airy spacing for long reading' : 'Tighter panels for fast sessions'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="q5-displayname" className="block text-sm font-semibold text-[#231F35] mb-1.5">
                    Display name (optional)
                  </label>
                  <input
                    id="q5-displayname"
                    type="text"
                    value={draft.displayName}
                    onChange={(e) => updateField('displayName', e.target.value)}
                    placeholder="Maya Lin"
                    className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-2.5 text-[16px]"
                  />
                </div>
                <div>
                  <label htmlFor="q5-motto" className="block text-sm font-semibold text-[#231F35] mb-1.5">
                    Conference motto (optional)
                  </label>
                  <input
                    id="q5-motto"
                    type="text"
                    value={draft.motto}
                    onChange={(e) => updateField('motto', e.target.value)}
                    placeholder="Brief, bold, diplomatic."
                    className="w-full rounded-[14px] border border-[#D4CCE2] bg-white px-4 py-2.5 text-[16px]"
                  />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="mt-5 rounded-[14px] bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm text-[#991B1B]">
              {error}
            </div>
          )}

          {/* Footer actions */}
          <div className="mt-8 pt-5 border-t border-[#E1E5EC] flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={handleBack}
              className="rounded-full border border-[#D4CCE2] bg-white px-5 py-2.5 text-[16px] font-semibold text-[#231F35] hover:bg-[#F3EEF8] inline-flex items-center gap-2 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{step === 1 ? 'Cancel' : 'Back'}</span>
            </button>

            {step < 5 ? (
              <button
                type="button"
                onClick={handleNext}
                className="cta-lift rounded-full bg-[#2D72D2] text-white px-6 py-2.5 text-[16px] font-semibold hover:bg-[#1E5BB8] inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>Next</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="cta-lift rounded-full bg-[#2D72D2] text-white px-7 py-2.5 text-[16px] font-semibold hover:bg-[#1E5BB8] disabled:opacity-60 inline-flex items-center gap-2 whitespace-nowrap"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Open my workspace</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
