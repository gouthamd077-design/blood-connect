"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  HeartPulse,
  Info,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  EDUCATION_SLIDES,
  ELIGIBILITY_QUESTIONS,
  GUIDELINE_VERSION,
  type EligibilityQuestion,
  type PreCheckResult,
} from "@/lib/domain/eligibility";
import {
  QUESTION_TEXT_HI,
  pickBestVoice,
  splitIntoSpeechSegments,
} from "@/lib/domain/speech";

type SpeechState = "idle" | "speaking" | "paused" | "completed" | "error";

export function EligibilityClient() {
  const router = useRouter();
  const [stage, setStage] = useState<"guide" | "quiz" | "result">("quiz");
  const [lang, setLang] = useState<"en" | "kn" | "hi">("en");
  const [showKnSubtitles, setShowKnSubtitles] = useState(true);

  // Voice assistant state (shared stable queue — NO fixed timers, NO auto-advance!)
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speechState, setSpeechState] = useState<SpeechState>("idle");
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [segmentProgress, setSegmentProgress] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  // Stable refs so React re-renders & browser GC never interrupt active utterances
  const cancelTokenRef = useRef(0);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const queueRef = useRef<string[]>([]);
  const queueIdxRef = useRef(0);
  const lastSpokenTextRef = useRef("");

  // Education guide state (manual advancement only — never cuts off speech!)
  const [slideIdx, setSlideIdx] = useState(0);

  // Quiz state
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [qIdx, setQIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PreCheckResult | null>(null);
  const [savedToAccount, setSavedToAccount] = useState(false);

  const visibleQuestions = useMemo(
    () => ELIGIBILITY_QUESTIONS.filter((q) => !q.showIf || q.showIf(answers)),
    [answers]
  );

  const currentQuestion = visibleQuestions[qIdx];
  const currentSlide = EDUCATION_SLIDES[slideIdx]!;

  // Load available browser TTS voices cleanly (handles async Chrome/Edge voice loading)
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const synth = window.speechSynthesis;
    const loadVoices = () => {
      const list = synth.getVoices();
      if (list.length > 0) setVoices(list);
    };
    const timer = window.setTimeout(loadVoices, 0);
    synth.addEventListener("voiceschanged", loadVoices);
    return () => {
      window.clearTimeout(timer);
      synth.removeEventListener("voiceschanged", loadVoices);
    };
  }, []);

  const stopSpeech = useCallback((nextState: SpeechState = "idle") => {
    cancelTokenRef.current += 1;
    queueRef.current = [];
    queueIdxRef.current = 0;
    if (activeUtteranceRef.current) {
      activeUtteranceRef.current.onend = null;
      activeUtteranceRef.current.onerror = null;
      activeUtteranceRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeechState(nextState);
    setSegmentProgress({ current: 0, total: 0 });
  }, []);

  // Cleanup speech strictly on unmount
  useEffect(() => {
    return () => {
      cancelTokenRef.current += 1;
      if (activeUtteranceRef.current) {
        activeUtteranceRef.current.onend = null;
        activeUtteranceRef.current.onerror = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakQueueSequentially = useCallback(
    (fullText: string, language: "en" | "kn" | "hi") => {
      if (!voiceEnabled) return;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setSpeechError("Your browser does not support voice playback. All questions remain visible as text.");
        setSpeechState("error");
        return;
      }

      const segments = splitIntoSpeechSegments(fullText);
      if (segments.length === 0) return;

      // Cancel any previous playback cleanly with a fresh token
      cancelTokenRef.current += 1;
      const myToken = cancelTokenRef.current;
      const synth = window.speechSynthesis;
      if (activeUtteranceRef.current) {
        activeUtteranceRef.current.onend = null;
        activeUtteranceRef.current.onerror = null;
        activeUtteranceRef.current = null;
      }
      synth.cancel();

      lastSpokenTextRef.current = fullText;
      queueRef.current = segments;
      queueIdxRef.current = 0;
      setSpeechError(null);

      const availableVoices = voices.length > 0 ? voices : synth.getVoices();
      const { voice, exactLanguageAvailable } = pickBestVoice(availableVoices, language);
      if (!exactLanguageAvailable && (language === "kn" || language === "hi")) {
        setVoiceNote(
          language === "kn"
            ? "No native Kannada TTS voice is installed on this browser — using fallback voice. Text remains visible in Kannada."
            : "No native Hindi TTS voice is installed on this browser — using fallback voice. Text remains visible in Hindi."
        );
      } else {
        setVoiceNote(null);
      }

      setSpeechState("speaking");

      const speakNext = () => {
        if (cancelTokenRef.current !== myToken) return;
        const idx = queueIdxRef.current;
        if (idx >= queueRef.current.length) {
          activeUtteranceRef.current = null;
          setSpeechState("completed");
          return;
        }

        const seg = queueRef.current[idx]!;
        const utter = new SpeechSynthesisUtterance(seg);
        utter.lang =
          language === "kn" ? "kn-IN" : language === "hi" ? "hi-IN" : "en-IN";
        if (voice) utter.voice = voice;
        utter.rate = 0.92;
        utter.pitch = 1.0;

        setSegmentProgress({ current: idx + 1, total: queueRef.current.length });

        utter.onend = () => {
          // Ignore stale events from cancelled playback
          if (cancelTokenRef.current !== myToken) return;
          activeUtteranceRef.current = null;
          queueIdxRef.current += 1;
          speakNext();
        };

        utter.onerror = (evt) => {
          // Intentional cancel/interrupt is NOT a playback failure
          if (
            cancelTokenRef.current !== myToken ||
            evt.error === "canceled" ||
            evt.error === "interrupted"
          ) {
            return;
          }
          activeUtteranceRef.current = null;
          setSpeechError(
            `Voice playback error (${evt.error}). Tap Retry or continue reading the question text.`
          );
          setSpeechState("error");
        };

        // Hold strong reference in ref so Chromium does not GC mid-sentence
        activeUtteranceRef.current = utter;
        synth.speak(utter);
      };

      // Small yield after synth.cancel() so Chromium/Safari clears previous buffer reliably
      window.setTimeout(() => {
        if (cancelTokenRef.current === myToken) speakNext();
      }, 60);
    },
    [voiceEnabled, voices]
  );

  function buildQuestionSpeechText(q: EligibilityQuestion): string {
    const hi = QUESTION_TEXT_HI[q.id];
    const parts: string[] = [];
    if (lang === "kn") {
      parts.push(q.questionKn);
      if (q.hintKn) parts.push(q.hintKn);
    } else if (lang === "hi") {
      parts.push(hi?.q ?? q.questionEn);
      if (hi?.hint) parts.push(hi.hint);
    } else {
      parts.push(q.questionEn);
      if (q.hintEn) parts.push(q.hintEn);
    }
    if (q.type === "choice" && q.options?.length) {
      const optionLabels = q.options.map((opt) =>
        lang === "kn" ? opt.kn : opt.en
      );
      parts.push(
        lang === "kn"
          ? `ಆಯ್ಕೆಗಳು: ${optionLabels.join(", ")}.`
          : lang === "hi"
            ? `विकल्प: ${optionLabels.join(", ")}.`
            : `Options: ${optionLabels.join(", ")}.`
      );
    }
    return parts.join(" ");
  }

  function pauseSpeech() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.pause();
      setSpeechState("paused");
    }
  }

  function resumeSpeech() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.resume();
      setSpeechState("speaking");
    }
  }

  function goToQuestion(nextIdx: number) {
    // Always stop current question speech cleanly before switching questions
    stopSpeech("idle");
    setSpeechError(null);
    setQIdx(Math.max(0, Math.min(visibleQuestions.length - 1, nextIdx)));
  }

  function switchStage(next: "guide" | "quiz") {
    stopSpeech("idle");
    setSpeechError(null);
    setStage(next);
  }

  async function submitPreCheck() {
    stopSpeech("idle");
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/eligibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: lang === "hi" ? "en" : lang, answers }),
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
      // Step 2: Automatically open the Donor Information form after passing preliminary eligibility.
      if (data.result.outcome === "basic_criteria_satisfied") {
        window.setTimeout(() => {
          router.push("/donate/register");
        }, 1500);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to submit pre-check."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const currentHi = currentQuestion ? QUESTION_TEXT_HI[currentQuestion.id] : undefined;
  const activeQuestionText = currentQuestion
    ? buildQuestionSpeechText(currentQuestion)
    : "";
  const activeSlideText =
    lang === "kn"
      ? `${currentSlide.titleKn}. ${currentSlide.captionKn}`
      : `${currentSlide.titleEn}. ${currentSlide.narrationEn}`;

  const canGoNext =
    currentQuestion !== undefined &&
    Boolean((answers[currentQuestion.id] ?? "").trim() || currentQuestion.id === "previousDonationDate");

  return (
    <div className="space-y-6">
      {/* Language & Step Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#D0C9BE] bg-white p-1">
          {(
            [
              { id: "en", label: "English" },
              { id: "kn", label: "ಕನ್ನಡ" },
              { id: "hi", label: "हिंदी" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                stopSpeech("idle");
                setLang(item.id);
              }}
              className={`min-h-[38px] rounded-lg px-3.5 text-[14px] font-semibold ${
                lang === item.id
                  ? "bg-[#19283E] text-white"
                  : "text-[#526074] hover:text-[#19283E]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => switchStage("guide")}
            className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${
              stage === "guide"
                ? "bg-[#FAE8EC] text-[#BE2142]"
                : "bg-white text-[#526074] border border-[#E5E0D8]"
            }`}
          >
            1. Illustrated guide
          </button>
          <button
            type="button"
            onClick={() => switchStage("quiz")}
            className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${
              stage === "quiz" || stage === "result"
                ? "bg-[#FAE8EC] text-[#BE2142]"
                : "bg-white text-[#526074] border border-[#E5E0D8]"
            }`}
          >
            2. Eligibility questionnaire
          </button>
        </div>
      </div>

      {/* Preliminary Screening Transparency Notice */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#E8D2A3] bg-[#FDF2DC] px-4 py-3 text-[13px] text-[#734809]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#D99A36]" aria-hidden="true" />
        <p>
          <strong>Preliminary screening only ({GUIDELINE_VERSION}):</strong>{" "}
          Questions follow general Indian blood donation reference criteria and
          may be updated by authorised hospital medical officers. Final
          eligibility and haemoglobin screening are always decided in person at
          the licensed blood centre.
        </p>
      </div>

      {/* Voice Assistant Control Bar (Available on BOTH Guide & Questionnaire) */}
      {stage !== "result" && (
        <section
          aria-label="Voice assistant controls"
          className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#DC2626]">
                {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </span>
              <div>
                <p className="text-[13px] font-extrabold text-[#0F172A]">
                  Voice Assistant{" "}
                  <span className="font-semibold text-[#64748B]">
                    ·{" "}
                    {speechState === "speaking"
                      ? `Reading part ${segmentProgress.current} of ${segmentProgress.total}…`
                      : speechState === "paused"
                        ? "Paused"
                        : speechState === "completed"
                          ? "Finished reading — select your answer below"
                          : speechState === "error"
                            ? "Playback error"
                            : "Ready (waits for your answer)"}
                  </span>
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Reads one complete question at a time via sequential sentence
                  queue. Never skips words or auto-advances.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (voiceEnabled) stopSpeech("idle");
                setVoiceEnabled((v) => !v);
              }}
              aria-pressed={voiceEnabled}
              className={`rounded-xl px-3 py-1.5 text-[12px] font-bold border ${
                voiceEnabled
                  ? "border-[#16A34A] bg-[#F0FDF4] text-[#15803D]"
                  : "border-[#CBD5E1] bg-[#F8FAFC] text-[#475569]"
              }`}
            >
              {voiceEnabled ? "Voice Enabled" : "Voice Disabled"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!voiceEnabled}
              onClick={() =>
                speakQueueSequentially(
                  stage === "quiz" ? activeQuestionText : activeSlideText,
                  lang
                )
              }
              className="bc-btn-primary !min-h-[38px] !px-3.5 !text-[12px]"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Play Voice
            </button>
            <button
              type="button"
              disabled={speechState !== "speaking"}
              onClick={pauseSpeech}
              className="bc-btn-neutral !min-h-[38px] !px-3 !text-[12px]"
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              Pause
            </button>
            <button
              type="button"
              disabled={speechState !== "paused"}
              onClick={resumeSpeech}
              className="bc-btn-neutral !min-h-[38px] !px-3 !text-[12px]"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Resume
            </button>
            <button
              type="button"
              disabled={!voiceEnabled}
              onClick={() =>
                speakQueueSequentially(
                  stage === "quiz" ? activeQuestionText : activeSlideText,
                  lang
                )
              }
              className="bc-btn-neutral !min-h-[38px] !px-3 !text-[12px]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Replay Question
            </button>
            <button
              type="button"
              disabled={speechState === "idle" || speechState === "completed"}
              onClick={() => stopSpeech("idle")}
              className="bc-btn-neutral !min-h-[38px] !px-3 !text-[12px]"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              Stop Voice
            </button>
          </div>

          {voiceNote && (
            <p className="rounded-xl bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#475569]">
              {voiceNote}
            </p>
          )}
          {speechError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] text-[#991B1B]"
            >
              <span>{speechError}</span>
              <button
                type="button"
                onClick={() =>
                  speakQueueSequentially(
                    lastSpokenTextRef.current || activeQuestionText,
                    lang
                  )
                }
                className="rounded-lg bg-[#DC2626] px-2.5 py-1 text-[11px] font-bold text-white"
              >
                Retry
              </button>
            </div>
          )}
        </section>
      )}

      {/* STAGE 1: Illustrated Guide (manual step, speech never interrupted by timers) */}
      {stage === "guide" && (
        <div className="bc-card-elevated overflow-hidden bg-white">
          <div className="bg-[#FCF6F5] px-6 py-8 md:px-10 md:py-10 bc-fade-in" key={currentSlide.id}>
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E5E0D8] px-3 py-1 text-[12px] font-semibold text-[#BE2142]">
                <HeartPulse className="h-3.5 w-3.5" aria-hidden="true" />
                Slide {slideIdx + 1} of {EDUCATION_SLIDES.length}
              </span>
              <span className="text-[13px] font-medium text-[#526074]">
                Manual pace (no auto-skip)
              </span>
            </div>

            <h2 className="mt-5 text-[24px] font-extrabold text-[#19283E] md:text-[30px]">
              {lang === "kn" ? currentSlide.titleKn : currentSlide.titleEn}
            </h2>

            <p className="mt-3 max-w-2xl text-[17px] leading-[1.6] text-[#19283E]">
              {currentSlide.narrationEn}
            </p>

            {showKnSubtitles && (
              <p className="bc-kannada mt-4 max-w-2xl rounded-xl border border-[#E5E0D8] bg-white px-4 py-3 text-[16px] leading-[1.65] text-[#526074]">
                {currentSlide.captionKn}
              </p>
            )}

            <div className="mt-6 flex items-center gap-2">
              {EDUCATION_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    stopSpeech("idle");
                    setSlideIdx(idx);
                  }}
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

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E0D8] bg-white px-5 py-4 md:px-10">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={slideIdx === 0}
                onClick={() => {
                  stopSpeech("idle");
                  setSlideIdx((i) => Math.max(0, i - 1));
                }}
                className="bc-btn-neutral !min-h-[42px]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </button>
              <button
                type="button"
                disabled={slideIdx >= EDUCATION_SLIDES.length - 1}
                onClick={() => {
                  stopSpeech("idle");
                  setSlideIdx((i) => Math.min(EDUCATION_SLIDES.length - 1, i + 1));
                }}
                className="bc-btn-neutral !min-h-[42px]"
              >
                Next Slide
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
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
                onClick={() => switchStage("quiz")}
                className="bc-btn-primary !min-h-[42px]"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                Start questionnaire
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STAGE 2: One question per screen, NEVER auto-advances */}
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
                : lang === "hi"
                  ? currentHi?.q ?? currentQuestion.questionEn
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
            {(currentQuestion.hintEn || currentQuestion.hintKn || currentHi?.hint) && (
              <p className="mt-3 rounded-xl bg-[#F7F5F2] px-3.5 py-2.5 text-[13px] text-[#526074]">
                {lang === "kn"
                  ? currentQuestion.hintKn
                  : lang === "hi"
                    ? currentHi?.hint ?? currentQuestion.hintEn
                    : currentQuestion.hintEn}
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
                      aria-pressed={selected}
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

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0EDE8] pt-5">
            <button
              type="button"
              onClick={() =>
                qIdx === 0 ? switchStage("guide") : goToQuestion(qIdx - 1)
              }
              className="bc-btn-neutral"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {qIdx === 0 ? "Guide" : "Previous Question"}
            </button>

            {qIdx < visibleQuestions.length - 1 ? (
              <button
                type="button"
                disabled={!canGoNext}
                onClick={() => goToQuestion(qIdx + 1)}
                className="bc-btn-primary"
                title={canGoNext ? "Go to next question" : "Select an answer first"}
              >
                Next Question
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={submitPreCheck}
                disabled={submitting || !canGoNext}
                className="bc-btn-primary"
              >
                {submitting ? "Evaluating..." : "See preliminary outcome"}
              </button>
            )}
          </div>
          {!canGoNext && (
            <p className="mt-2 text-right text-[12px] text-[#64748B]">
              Select or enter your answer to enable Next Question.
            </p>
          )}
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
                <p className="w-full rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-[13px] font-semibold text-[#166534]">
                  Preliminary criteria satisfied — opening your Donor Information
                  form now…
                </p>
                <Link href="/donate/register" className="bc-btn-primary">
                  Continue to Donor Information Form →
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
                stopSpeech("idle");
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
