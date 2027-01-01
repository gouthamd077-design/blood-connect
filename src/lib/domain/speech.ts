/**
 * Pure sentence-boundary splitter for reliable Web Speech API playback.
 * Long utterances can silently truncate in Chromium/Android TTS engines;
 * splitting into natural segments and chaining strictly via `onend` avoids cutoffs.
 */
export function splitIntoSpeechSegments(rawText: string, maxChars = 160): string[] {
  const cleaned = rawText.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  // Split on sentence punctuation (including Devanagari danda `।`)
  const sentences = cleaned
    .split(/(?<=[.?!।;:])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const segments: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxChars) {
      segments.push(sentence);
      continue;
    }
    // Further split very long sentences on commas, then words — never dropping words
    const clauses = sentence.split(/(?<=,)\s+/).filter(Boolean);
    let buffer = "";
    for (const clause of clauses) {
      if (!buffer) {
        if (clause.length <= maxChars) {
          buffer = clause;
        } else {
          const words = clause.split(/\s+/);
          let wbuf = "";
          for (const w of words) {
            if (!wbuf) wbuf = w;
            else if (wbuf.length + 1 + w.length <= maxChars) wbuf += ` ${w}`;
            else {
              segments.push(wbuf);
              wbuf = w;
            }
          }
          if (wbuf) buffer = wbuf;
        }
      } else if (buffer.length + 1 + clause.length <= maxChars) {
        buffer += ` ${clause}`;
      } else {
        segments.push(buffer);
        buffer = clause;
      }
    }
    if (buffer) segments.push(buffer);
  }
  return segments;
}

export function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  lang: "en" | "kn" | "hi"
): { voice: SpeechSynthesisVoice | null; exactLanguageAvailable: boolean } {
  if (!voices.length) return { voice: null, exactLanguageAvailable: false };
  const preferred =
    lang === "kn"
      ? ["kn-in", "kn"]
      : lang === "hi"
        ? ["hi-in", "hi"]
        : ["en-in", "en-gb", "en-us", "en"];

  for (const prefix of preferred) {
    const match = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (match) return { voice: match, exactLanguageAvailable: true };
  }

  // Fallback to Indian English or default system voice while transparently flagging it
  const enFallback =
    voices.find((v) => v.lang.toLowerCase().startsWith("en-in")) ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
    voices[0] ??
    null;
  return { voice: enFallback, exactLanguageAvailable: false };
}

/** Optional Hindi display/voice text map for existing medically reviewed draft questions */
export const QUESTION_TEXT_HI: Record<string, { q: string; hint?: string }> = {
  age: {
    q: "आपकी उम्र कितने वर्ष है?",
    hint: "स्वैच्छिक रक्तदान सामान्यतः 18 से 65 वर्ष की आयु के बीच किया जाता है। अंतिम पुष्टि रक्त केंद्र करेगा।",
  },
  weightKg: {
    q: "आपका अनुमानित वजन कितने किलोग्राम है?",
    hint: "सामान्यतः न्यूनतम वजन 45 किलोग्राम (350 mL के लिए) या 50 किलोग्राम (450 mL के लिए) होना चाहिए।",
  },
  previousDonation: {
    q: "क्या आपने पहले रक्तदान किया है?",
  },
  previousDonationDate: {
    q: "आपका पिछला रक्तदान कब हुआ था?",
    hint: "यदि तारीख याद न हो तो खाली छोड़ दें और रक्त केंद्र को बताएं।",
  },
  previousDonationType: {
    q: "आपका पिछला रक्तदान किस प्रकार का था?",
  },
  generalHealth: {
    q: "क्या आप आज स्वस्थ महसूस कर रहे हैं और आपको बुखार, सर्दी या कोई बीमारी नहीं है?",
  },
  recentInfection: {
    q: "क्या पिछले 14 दिनों में आपको कोई संक्रमण, बुखार या एंटीबायोटिक दवा लेनी पड़ी है?",
  },
  recentProcedures: {
    q: "क्या पिछले 6 महीनों में आपकी कोई सर्जरी, टैटू, पियर्सिंग या एक्यूपंक्चर हुआ है?",
  },
  medicationTreatment: {
    q: "क्या आप वर्तमान में कोई नियमित दवा ले रहे हैं या किसी चिकित्सा उपचार में हैं?",
  },
  recentVaccination: {
    q: "क्या आपने पिछले 4 सप्ताह में कोई टीका लगवाया है?",
  },
  dentalWork: {
    q: "क्या पिछले 7 दिनों में आपने कोई दांत निकलवाया है या बड़ा दंत उपचार कराया है?",
  },
  recentTravel: {
    q: "क्या आपने पिछले 3 महीनों में मलेरिया प्रभावित क्षेत्र की यात्रा की है?",
  },
  pregnancyPostpartum: {
    q: "जहाँ लागू हो: क्या आप गर्भवती हैं, स्तनपान करा रही हैं या पिछले 6 से 12 महीनों में प्रसव हुआ है?",
  },
  hydrationMeals: {
    q: "क्या आपने पिछले 4 घंटों में सही भोजन किया है और आज पर्याप्त पानी पिया है?",
  },
};
