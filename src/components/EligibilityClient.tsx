"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  HeartPulse,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
  Info,
  Clock,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  EDUCATION_SLIDES,
  ELIGIBILITY_QUESTIONS,
  GUIDELINE_VERSION,
  type PreCheckResult,
} from "@/lib/domain/eligibility";

export function EligibilityClient() {
  const [stage, setStage] = useState<"guide" | "quiz" | "result">("guide");
  const [lang, setLang] = useState<"en" | "kn">("en");
  const [showKnSubtitles, setShowKnSubtitles] = useState(true);

  // Education player state
  const [slideIdx, setSlideIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Quiz state
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [qIdx, setQIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PreCheckResult | null>(null);
  const [savedToAccount, setSavedToAccount] = useState(false);

  const visibleQuestions = useMemo(
    () =>
      ELIGIBILITY_QUESTIONS.filter((q) => !q.showIf || q.showIf(answers)),
    [answers]
  );

  const currentQuestion = visibleQuestions[qIdx];
  const currentSlide = EDUCATION_SLIDES[slideIdx]!;

  // Speech narration fallback for English illustrated guide
  useEffect(() => {
    if (stage !== "guide" || !playing) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }

    if (!muted && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(currentSlide.narrationEn);
      utter.lang = "en-IN";
      utter.rate = 0.96;
      window.speechSynthesis.speak(utter);
    }

    timerRef.current = setTimeout(() => {
      if (slideIdx < EDUCATION_SLIDES.length - 1) {
        setSlideIdx((i) => i + 1);
      } else {
        setPlaying(false);
      }
    }, currentSlide.durationSec * 1000);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [stage, playing, slideIdx, muted, currentSlide]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function stopAndStartQuiz() {
    setPlaying(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setStage("quiz");
  }

  async function submitPreCheck() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/eligibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: lang, answers }),
      });
      if (!res.ok) {
        throw new Error("Could not evaluate pre-check right now. Please retry.");
      }
      const data = (await res.json()) as {
        result: PreCheckResult;
        savedToAccount: boolean;
      };
      setResult(data.result);
      setSavedToAccount(data.savedToAccount);
      setStage("result");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to submit pre-check."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Language & Step Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#D0C9BE] bg-white p-1">
          <button
            type="button"
            onClick={() => setLang("en")}
            className={`min-h-[38px] rounded-lg px-3.5 text-[14px] font-semibold ${
              lang === "en"
                ? "bg-[#19283E] text-white"
                : "text-[#526074] hover:text-[#19283E]"
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLang("kn")}
            className={`bc-kannada min-h-[38px] rounded-lg px-3.5 text-[14px] font-semibold ${
              lang === "kn"
                ? "bg-[#19283E] text-white"
                : "text-[#526074] hover:text-[#19283E]"
            }`}
          >
            ಕನ್ನಡ
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setStage("guide")}
            className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${
              stage === "guide"
                ? "bg-[#FAE8EC] text-[#BE2142]"
                : "bg-white text-[#526074] border border-[#E5E0D8]"
            }`}
          >
            1. Illustrated guide (~40s)
          </button>
          <button
            type="button"
            onClick={stopAndStartQuiz}
            className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${
              stage === "quiz" || stage === "result"
                ? "bg-[#FAE8EC] text-[#BE2142]"
                : "bg-white text-[#526074] border border-[#E5E0D8]"
            }`}
          >
            2. Pre-check questions
          </button>
        </div>
      </div>

      {/* Medical Officer Approval Transparency Notice */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#E8D2A3] bg-[#FDF2DC] px-4 py-3 text-[13px] text-[#734809]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#D99A36]" aria-hidden="true" />
        <p>
          <strong>Draft pilot guidance ({GUIDELINE_VERSION}):</strong> This
          illustrated guide uses browser speech narration as a placeholder until
          clinician-recorded audio is approved. This pre-check never grants
          medical clearance — an authorized blood centre medical officer must
          approve rules before launch and perform screening in person.
        </p>
      </div>

      {/* STAGE 1: 35–45s Bilingual Illustrated Guide */}
      {stage === "guide" && (
        <div className="bc-card-elevated overflow-hidden bg-white">
          <div className="bg-[#FCF6F5] px-6 py-8 md:px-10 md:py-10 bc-fade-in" key={currentSlide.id}>
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E5E0D8] px-3 py-1 text-[12px] font-semibold text-[#BE2142]">
                <HeartPulse className="h-3.5 w-3.5" aria-hidden="true" />
                Slide {slideIdx + 1} of {EDUCATION_SLIDES.length}
              </span>
              <span className="text-[13px] font-medium text-[#526074]">
                ~40s illustrated guide
              </span>
            </div>

            <h2 className="mt-5 text-[24px] font-extrabold text-[#19283E] md:text-[30px]">
              {lang === "kn" ? currentSlide.titleKn : currentSlide.titleEn}
            </h2>

            {/* English captions */}
            <p className="mt-3 max-w-2xl text-[17px] leading-[1.6] text-[#19283E]">
              {currentSlide.narrationEn}
            </p>

            {/* Optional Kannada subtitles */}
            {showKnSubtitles && (
              <p className="bc-kannada mt-4 max-w-2xl rounded-xl border border-[#E5E0D8] bg-white px-4 py-3 text-[16px] leading-[1.65] text-[#526074]">
                {currentSlide.captionKn}
              </p>
            )}

            {/* Progress dots */}
            <div className="mt-6 flex items-center gap-2">
              {EDUCATION_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Go to slide ${idx + 1}: ${s.titleEn}`}
                  className={`h-2 rounded-full transition-all ${
                    idx === slideIdx
                      ? "w-8 bg-[#BE2142]"
                      : idx < slideIdx
                        ? "w-4 bg-[#E69EAE]"
                        : "w-4 bg-[#E5E0D8]"
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E0D8] bg-white px-5 py-4 md:px-10">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="bc-btn-primary !min-h-[44px]"
              >
                {playing ? (
                  <>
                    <Pause className="h-4 w-4" aria-hidden="true" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" aria-hidden="true" />{" "}
                    {slideIdx === EDUCATION_SLIDES.length - 1 ? "Play" : "Play guide"}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlideIdx(0);
                  setPlaying(true);
                }}
                className="bc-btn-neutral !min-h-[44px] !px-3.5"
                title="Replay from beginning"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Replay
              </button>
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                className="bc-btn-neutral !min-h-[44px] !px-3.5"
                aria-label={muted ? "Unmute English narration" : "Mute English narration"}
              >
                {muted ? (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">{muted ? "Muted" : "Audio on"}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[14px] text-[#526074]">
                <input
                  type="checkbox"
                  checked={showKnSubtitles}
                  onChange={(e) => setShowKnSubtitles(e.target.checked)}
                  className="h-4 w-4 rounded border-[#D0C9BE] accent-[#BE2142]"
                />
                <span>Kannada subtitles</span>
              </label>
              <button
                type="button"
                onClick={stopAndStartQuiz}
                className="bc-btn-secondary !min-h-[44px]"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                Skip to pre-check
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STAGE 2: One question per screen bilingual pre-check */}
      {stage === "quiz" && currentQuestion && (
        <div className="bc-card-elevated mx-auto max-w-2xl bg-white p-6 md:p-8 bc-fade-in">
          <div className="flex items-center justify-between text-[13px] font-semibold text-[#526074]">
            <span>
              Question {qIdx + 1} of {visibleQuestions.length}
            </span>
            <span>{Math.round(((qIdx + 1) / visibleQuestions.length) * 100)}%</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#F0EDE8]">
            <div
              className="h-full rounded-full bg-[#BE2142] transition-all duration-200"
              style={{
                width: `${((qIdx + 1) / visibleQuestions.length) * 100}%`,
              }}
            />
          </div>

          <div className="mt-6">
            <h2
              className={`text-[22px] font-bold leading-[1.35] text-[#19283E] ${
                lang === "kn" ? "bc-kannada" : ""
              }`}
            >
              {lang === "kn"
                ? currentQuestion.questionKn
                : currentQuestion.questionEn}
            </h2>
            <p
              className={`mt-1.5 text-[14px] text-[#526074] ${
                lang === "kn" ? "" : "bc-kannada"
              }`}
            >
              {lang === "kn"
                ? currentQuestion.questionEn
                : currentQuestion.questionKn}
            </p>
            {(currentQuestion.hintEn || currentQuestion.hintKn) && (
              <p className="mt-3 rounded-xl bg-[#F7F5F2] px-3.5 py-2.5 text-[13px] text-[#526074]">
                {lang === "kn" ? currentQuestion.hintKn : currentQuestion.hintEn}
              </p>
            )}
          </div>

          <div className="mt-6">
            {currentQuestion.type === "choice" && currentQuestion.options && (
              <div className="space-y-2.5">
                {currentQuestion.options.map((opt) => {
                  const selected = answers[currentQuestion.id] === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          [currentQuestion.id]: opt.value,
                        }))
                      }
                      className={`flex min-h-[52px] w-full flex-col items-start justify-center rounded-xl border px-4 py-3 text-left transition-colors ${
                        selected
                          ? "border-[#BE2142] bg-[#FCF6F5]"
                          : "border-[#D0C9BE] bg-white hover:border-[#BE2142]"
                      }`}
                    >
                      <span className="text-[15px] font-semibold text-[#19283E]">
                        {lang === "kn" ? opt.kn : opt.en}
                      </span>
                      <span className="bc-kannada text-[13px] text-[#526074]">
                        {lang === "kn" ? opt.en : opt.kn}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {currentQuestion.type === "number" && (
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={currentQuestion.min}
                  max={currentQuestion.max}
                  value={answers[currentQuestion.id] ?? ""}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [currentQuestion.id]: e.target.value,
                    }))
                  }
                  placeholder={`Enter value (${currentQuestion.unit ?? ""})`}
                  className="bc-input max-w-[220px]"
                />
                {currentQuestion.unit && (
                  <span className="text-[15px] font-medium text-[#526074]">
                    {currentQuestion.unit}
                  </span>
                )}
              </div>
            )}

            {currentQuestion.type === "date" && (
              <input
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={answers[currentQuestion.id] ?? ""}
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [currentQuestion.id]: e.target.value,
                  }))
                }
                className="bc-input max-w-[260px]"
              />
            )}
          </div>

          {error && (
            <p role="alert" className="mt-4 text-[14px] font-medium text-[#BE2142]">
              {error}
            </p>
          )}

          <div className="mt-8 flex items-center justify-between gap-3 border-t border-[#F0EDE8] pt-5">
            <button
              type="button"
              onClick={() => (qIdx === 0 ? setStage("guide") : setQIdx((i) => i - 1))}
              className="bc-btn-neutral"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </button>

            {qIdx < visibleQuestions.length - 1 ? (
              <button
                type="button"
                onClick={() => setQIdx((i) => i + 1)}
                className="bc-btn-primary"
              >
                Next
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={submitPreCheck}
                disabled={submitting}
                className="bc-btn-primary"
              >
                {submitting ? "Evaluating..." : "See preliminary outcome"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* STAGE 3: Preliminary Outcome */}
      {stage === "result" && result && (
        <div className="bc-card-elevated mx-auto max-w-2xl bg-white p-6 md:p-8 bc-fade-in">
          <div className="flex items-start gap-3">
            {result.outcome === "basic_criteria_satisfied" ? (
              <div className="rounded-xl bg-[#E6F5ED] p-3 text-[#18834B]">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </div>
            ) : result.outcome === "possible_temporary_deferral" ? (
              <div className="rounded-xl bg-[#FDF2DC] p-3 text-[#D99A36]">
                <Clock className="h-7 w-7" aria-hidden="true" />
              </div>
            ) : (
              <div className="rounded-xl bg-[#FDF2DC] p-3 text-[#D99A36]">
                <AlertTriangle className="h-7 w-7" aria-hidden="true" />
              </div>
            )}
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-wide text-[#526074]">
                Preliminary pre-check outcome • {result.guidelineVersion}
              </p>
              <h2 className="mt-1 text-[24px] font-extrabold text-[#19283E]">
                {result.outcome === "basic_criteria_satisfied"
                  ? "Basic criteria appear satisfied"
                  : result.outcome === "possible_temporary_deferral"
                    ? "Possible temporary deferral"
                    : "Medical review required"}
              </h2>
            </div>
          </div>

          <ul className="mt-5 space-y-2 rounded-xl bg-[#F7F5F2] p-4 text-[14px] text-[#19283E]">
            {result.reasons.map((r, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#526074]" />
                <span>{r}</span>
              </li>
            ))}
          </ul>

          <div className="mt-5 space-y-2 text-[15px] text-[#19283E]">
            <p className="font-semibold">Next step</p>
            <p className="text-[#526074]">{result.nextStepEn}</p>
            <p className="bc-kannada text-[14px] text-[#526074]">
              {result.nextStepKn}
            </p>
          </div>

          {savedToAccount && (
            <p className="mt-4 rounded-xl bg-[#E6F5ED] px-3.5 py-2 text-[13px] font-medium text-[#115E36]">
              Saved to your donor profile screening history. Final clearance
              still requires in-person screening at a licensed centre.
            </p>
          )}

          <div className="mt-7 flex flex-wrap gap-3 border-t border-[#F0EDE8] pt-5">
            {result.outcome === "basic_criteria_satisfied" ? (
              <>
                <Link href="/register?role=donor" className="bc-btn-primary">
                  Apply to donate / Register as donor
                </Link>
                <Link href="/dashboard/donor" className="bc-btn-secondary">
                  Open donor workspace
                </Link>
              </>
            ) : (
              <p className="w-full rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[13px] font-medium text-[#92400E]">
                Applying to donate stays locked until preliminary criteria are
                satisfied (or cleared in person by a licensed blood centre
                medical officer).
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setAnswers({});
                setQIdx(0);
                setResult(null);
                setStage("quiz");
              }}
              className="bc-btn-neutral"
            >
              Retake pre-check
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
