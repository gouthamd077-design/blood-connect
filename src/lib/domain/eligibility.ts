import type { ScreeningOutcome } from "../types";

export const GUIDELINE_VERSION = "PILOT-PRECHECK-V2.0-DRAFT";

export interface BilingualOption {
  value: string;
  en: string;
  kn: string;
}

export interface EligibilityQuestion {
  id: string;
  type: "number" | "date" | "choice";
  questionEn: string;
  questionKn: string;
  hintEn?: string;
  hintKn?: string;
  options?: BilingualOption[];
  min?: number;
  max?: number;
  unit?: string;
  showIf?: (answers: Record<string, string>) => boolean;
}

export const ELIGIBILITY_QUESTIONS: EligibilityQuestion[] = [
  {
    id: "age",
    type: "number",
    questionEn: "What is your age in years?",
    questionKn: "ನಿಮ್ಮ ವಯಸ್ಸು ಎಷ್ಟು?",
    hintEn: "Voluntary whole blood donation generally applies between 18 and 65 years (confirm with the blood centre).",
    hintKn: "ಸಾಮಾನ್ಯವಾಗಿ 18 ರಿಂದ 65 ವರ್ಷದೊಳಗಿನವರು ರಕ್ತದಾನ ಮಾಡಬಹುದು (ರಕ್ತ ಕೇಂದ್ರದಲ್ಲಿ ದೃಢಪಡಿಸಿ).",
    min: 10,
    max: 100,
    unit: "years",
  },
  {
    id: "weightKg",
    type: "number",
    questionEn: "What is your approximate body weight (kg)?",
    questionKn: "ನಿಮ್ಮ ಅಂದಾಜು ತೂಕ ಎಷ್ಟು (ಕೆ.ಜಿ)?",
    hintEn: "Typical pilot reference minimum is 45 kg (for 350 mL) or 50 kg (for 450 mL).",
    hintKn: "ಸಾಮಾನ್ಯವಾಗಿ ಕನಿಷ್ಠ 45 ಕೆ.ಜಿ (350 mL) ಅಥವಾ 50 ಕೆ.ಜಿ (450 mL) ಇರಬೇಕು.",
    min: 20,
    max: 200,
    unit: "kg",
  },
  {
    id: "previousDonation",
    type: "choice",
    questionEn: "Have you donated blood before?",
    questionKn: "ನೀವು ಈ ಹಿಂದೆ ರಕ್ತದಾನ ಮಾಡಿದ್ದೀರಾ?",
    options: [
      { value: "no", en: "No, this would be my first time", kn: "ಇಲ್ಲ, ಇದು ನನ್ನ ಮೊದಲ ಬಾರಿ" },
      { value: "yes", en: "Yes", kn: "ಹೌದು" },
      { value: "not_sure", en: "Not sure", kn: "ಖಚಿತವಾಗಿಲ್ಲ" },
    ],
  },
  {
    id: "previousDonationDate",
    type: "date",
    questionEn: "When was your most recent blood donation?",
    questionKn: "ನಿಮ್ಮ ಕೊನೆಯ ರಕ್ತದಾನ ಯಾವಾಗ ನಡೆದಿತ್ತು?",
    hintEn: "Leave blank if unsure and discuss directly with the blood centre.",
    hintKn: "ದಿನಾಂಕ ನೆನಪಿಲ್ಲದಿದ್ದರೆ ಖಾಲಿ ಬಿಟ್ಟು ರಕ್ತ ಕೇಂದ್ರದೊಂದಿಗೆ ಮಾತನಾಡಿ.",
    showIf: (a) => a.previousDonation === "yes",
  },
  {
    id: "previousDonationType",
    type: "choice",
    questionEn: "What type of donation was it?",
    questionKn: "ಅದು ಯಾವ ರೀತಿಯ ದಾನವಾಗಿತ್ತು?",
    showIf: (a) => a.previousDonation === "yes",
    options: [
      { value: "whole_blood", en: "Whole blood", kn: "ಪೂರ್ಣ ರಕ್ತ" },
      { value: "platelets", en: "Platelets", kn: "ಪ್ಲೇಟ್‌ಲೆಟ್ಸ್" },
      { value: "plasma", en: "Plasma", kn: "ಪ್ಲಾಸ್ಮಾ" },
      { value: "not_sure", en: "Not sure", kn: "ಖಚಿತವಾಗಿಲ್ಲ" },
    ],
  },
  {
    id: "generalHealth",
    type: "choice",
    questionEn: "Are you feeling well and free from fever, cold or acute illness today?",
    questionKn: "ನೀವು ಇಂದು ಆರೋಗ್ಯವಾಗಿದ್ದೀರಾ ಮತ್ತು ಜ್ವರ, ಶೀತ ಅಥವಾ ತೀವ್ರ ಅಸ್ವಸ್ಥತೆ ಇಲ್ಲವೇ?",
    options: [
      { value: "yes", en: "Yes, feeling well", kn: "ಹೌದು, ಆರೋಗ್ಯವಾಗಿದ್ದೇನೆ" },
      { value: "no", en: "No, unwell or recovering", kn: "ಇಲ್ಲ, ಅಸ್ವಸ್ಥತೆ ಇದೆ" },
      { value: "not_sure", en: "Not sure", kn: "ಖಚಿತವಾಗಿಲ್ಲ" },
    ],
  },
  {
    id: "recentInfection",
    type: "choice",
    questionEn: "Have you had any infection, antibiotics, or fever in the last 14 days?",
    questionKn: "ಕಳೆದ 14 ದಿನಗಳಲ್ಲಿ ನಿಮಗೆ ಸೋಂಕು, ಜ್ವರ ಅಥವಾ ಆಂಟಿಬಯೋಟಿಕ್ ಚಿಕಿತ್ಸೆ ಆಗಿದೆಯೇ?",
    options: [
      { value: "no", en: "No", kn: "ಇಲ್ಲ" },
      { value: "yes", en: "Yes", kn: "ಹೌದು" },
      { value: "not_sure", en: "Not sure", kn: "ಖಚಿತವಾಗಿಲ್ಲ" },
    ],
  },
  {
    id: "recentProcedures",
    type: "choice",
    questionEn: "Have you had surgery, tattoo, piercing or acupuncture in the past 6 months?",
    questionKn: "ಕಳೆದ 6 ತಿಂಗಳಲ್ಲಿ ಶಸ್ತ್ರಚಿಕಿತ್ಸೆ, ಟ್ಯಾಟೂ, ಕಿವಿ/ಮೂಗು ಚುಚ್ಚುವಿಕೆ ಅಥವಾ ಅಕ್ಯುಪಂಕ್ಚರ್ ಆಗಿದೆಯೇ?",
    options: [
      { value: "no", en: "No", kn: "ಇಲ್ಲ" },
      { value: "yes", en: "Yes", kn: "ಹೌದು" },
      { value: "not_sure", en: "Not sure", kn: "ಖಚಿತವಾಗಿಲ್ಲ" },
    ],
  },
  {
    id: "medicationTreatment",
    type: "choice",
    questionEn: "Are you currently taking regular medication or undergoing ongoing medical treatment?",
    questionKn: "ನೀವು ಪ್ರಸ್ತುತ ನಿಯಮಿತ ಔಷಧಿಗಳನ್ನು ತೆಗೆದುಕೊಳ್ಳುತ್ತಿದ್ದೀರಾ ಅಥವಾ ಚಿಕಿತ್ಸೆಯಲ್ಲಿದ್ದೀರಾ?",
    options: [
      { value: "no", en: "No", kn: "ಇಲ್ಲ" },
      { value: "yes", en: "Yes", kn: "ಹೌದು" },
      { value: "not_sure", en: "Not sure", kn: "ಖಚಿತವಾಗಿಲ್ಲ" },
    ],
  },
  {
    id: "recentVaccination",
    type: "choice",
    questionEn: "Have you received any vaccination in the past 4 weeks?",
    questionKn: "ಕಳೆದ 4 ವಾರಗಳಲ್ಲಿ ಯಾವುದೇ ಲಸಿಕೆ ಪಡೆದಿದ್ದೀರಾ?",
    options: [
      { value: "no", en: "No", kn: "ಇಲ್ಲ" },
      { value: "yes", en: "Yes", kn: "ಹೌದು" },
      { value: "not_sure", en: "Not sure", kn: "ಖಚಿತವಾಗಿಲ್ಲ" },
    ],
  },
  {
    id: "dentalWork",
    type: "choice",
    questionEn: "Have you had dental extraction or major dental work in the last 7 days?",
    questionKn: "ಕಳೆದ 7 ದಿನಗಳಲ್ಲಿ ಹಲ್ಲು ತೆಗೆಸುವುದು ಅಥವಾ ಪ್ರಮುಖ ದಂತ ಚಿಕಿತ್ಸೆ ನಡೆದಿದೆಯೇ?",
    options: [
      { value: "no", en: "No", kn: "ಇಲ್ಲ" },
      { value: "yes", en: "Yes", kn: "ಹೌದು" },
      { value: "not_sure", en: "Not sure", kn: "ಖಚಿತವಾಗಿಲ್ಲ" },
    ],
  },
  {
    id: "recentTravel",
    type: "choice",
    questionEn: "Have you travelled to a malaria-affected or outbreak region in the past 3 months?",
    questionKn: "ಕಳೆದ 3 ತಿಂಗಳಲ್ಲಿ ಮಲೇರಿಯಾ ಅಥವಾ ಸಾಂಕ್ರಾಮಿಕ ರೋಗ ಪೀಡಿತ ಪ್ರದೇಶಕ್ಕೆ ಪ್ರಯಾಣಿಸಿದ್ದೀರಾ?",
    options: [
      { value: "no", en: "No", kn: "ಇಲ್ಲ" },
      { value: "yes", en: "Yes", kn: "ಹೌದು" },
      { value: "not_sure", en: "Not sure", kn: "ಖಚಿತವಾಗಿಲ್ಲ" },
    ],
  },
  {
    id: "pregnancyPostpartum",
    type: "choice",
    questionEn: "Where applicable: are you currently pregnant, breastfeeding, or postpartum (within 6–12 months)?",
    questionKn: "ಅನ್ವಯವಾಗುವ ಸಂದರ್ಭದಲ್ಲಿ: ನೀವು ಗರ್ಭಿಣಿಯಾಗಿದ್ದೀರಾ, ಹಾಲುಣಿಸುತ್ತಿದ್ದೀರಾ ಅಥವಾ ಕಳೆದ 6–12 ತಿಂಗಳಲ್ಲಿ ಹೆರಿಗೆಯಾಗಿದೆಯೇ?",
    options: [
      { value: "na", en: "Not applicable / No", kn: "ಅನ್ವಯಿಸುವುದಿಲ್ಲ / ಇಲ್ಲ" },
      { value: "yes", en: "Yes", kn: "ಹೌದು" },
      { value: "not_sure", en: "Not sure", kn: "ಖಚಿತವಾಗಿಲ್ಲ" },
    ],
  },
  {
    id: "hydrationMeals",
    type: "choice",
    questionEn: "Have you eaten a proper meal in the last 4 hours and hydrated well today?",
    questionKn: "ನೀವು ಕಳೆದ 4 ಗಂಟೆಗಳಲ್ಲಿ ಸರಿಯಾದ ಊಟ ಮಾಡಿದ್ದೀರಾ ಮತ್ತು ಸಾಕಷ್ಟು ನೀರು ಕುಡಿದಿದ್ದೀರಾ?",
    options: [
      { value: "yes", en: "Yes", kn: "ಹೌದು" },
      { value: "no", en: "Not yet", kn: "ಇನ್ನೂ ಇಲ್ಲ" },
      { value: "not_sure", en: "Not sure", kn: "ಖಚಿತವಾಗಿಲ್ಲ" },
    ],
  },
];

export interface PreCheckResult {
  outcome: ScreeningOutcome;
  guidelineVersion: string;
  reasons: string[];
  nextStepEn: string;
  nextStepKn: string;
}

export function evaluatePreCheck(
  answers: Record<string, string>,
  now: Date = new Date()
): PreCheckResult {
  const deferReasons: string[] = [];
  const reviewReasons: string[] = [];

  const age = Number(answers.age);
  if (!Number.isFinite(age) || age < 18 || age > 65) {
    reviewReasons.push("Age outside standard 18–65 year preliminary reference.");
  }

  const weight = Number(answers.weightKg);
  if (!Number.isFinite(weight) || weight < 45) {
    deferReasons.push("Weight below the 45 kg preliminary reference.");
  }

  if (answers.previousDonation === "yes" && answers.previousDonationDate) {
    const prev = new Date(answers.previousDonationDate);
    if (!Number.isNaN(prev.getTime())) {
      const daysSince = (now.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24);
      const minDays =
        answers.previousDonationType === "platelets"
          ? 14
          : answers.previousDonationType === "plasma"
            ? 28
            : 90;
      if (daysSince < minDays) {
        deferReasons.push(
          `Previous ${answers.previousDonationType || "blood"} donation appears less than ${minDays} days ago.`
        );
      }
    }
  } else if (answers.previousDonation === "not_sure") {
    reviewReasons.push("Previous donation timing needs confirmation with the centre.");
  }

  if (answers.generalHealth === "no") {
    deferReasons.push("Currently feeling unwell or recovering from acute illness.");
  } else if (answers.generalHealth === "not_sure") {
    reviewReasons.push("Current health status should be confirmed by screening staff.");
  }

  if (answers.recentInfection === "yes") {
    deferReasons.push("Recent infection, fever, or antibiotic course in the past 14 days.");
  } else if (answers.recentInfection === "not_sure") {
    reviewReasons.push("Recent infection or medication history needs review.");
  }

  if (answers.recentProcedures === "yes") {
    reviewReasons.push("Surgery, tattoo, piercing, or acupuncture within 6 months requires medical review.");
  } else if (answers.recentProcedures === "not_sure") {
    reviewReasons.push("Recent procedure history requires medical review.");
  }

  if (answers.medicationTreatment === "yes" || answers.medicationTreatment === "not_sure") {
    reviewReasons.push("Regular medication or ongoing treatment must be evaluated by a medical officer.");
  }

  if (answers.recentVaccination === "yes") {
    reviewReasons.push("Recent vaccination within 4 weeks should be checked against vaccine deferral periods.");
  } else if (answers.recentVaccination === "not_sure") {
    reviewReasons.push("Recent vaccination history needs confirmation.");
  }

  if (answers.dentalWork === "yes") {
    deferReasons.push("Major dental work or extraction within the last 7 days.");
  } else if (answers.dentalWork === "not_sure") {
    reviewReasons.push("Recent dental history needs confirmation.");
  }

  if (answers.recentTravel === "yes" || answers.recentTravel === "not_sure") {
    reviewReasons.push("Travel history needs evaluation by the blood centre.");
  }

  if (answers.pregnancyPostpartum === "yes") {
    deferReasons.push("Pregnancy, breastfeeding, or recent postpartum period may require temporary deferral.");
  } else if (answers.pregnancyPostpartum === "not_sure") {
    reviewReasons.push("Pregnancy or postpartum guidance should be confirmed with a doctor.");
  }

  if (answers.hydrationMeals === "no") {
    reviewReasons.push("Have a balanced meal and drink water before attending screening.");
  }

  if (reviewReasons.length > 0 && deferReasons.length === 0) {
    return {
      outcome: "medical_review_required",
      guidelineVersion: GUIDELINE_VERSION,
      reasons: reviewReasons,
      nextStepEn:
        "Speak with a licensed blood centre medical officer before donating. This pre-check cannot grant clearance.",
      nextStepKn:
        "ರಕ್ತದಾನ ಮಾಡುವ ಮೊದಲು ಪರವಾನಗಿ ಪಡೆದ ರಕ್ತ ಕೇಂದ್ರದ ವೈದ್ಯಾಧಿಕಾರಿಯೊಂದಿಗೆ ಮಾತನಾಡಿ. ಈ ಪೂರ್ವ-ಪರಿಶೀಲನೆ ಅಂತಿಮ ಅನುಮತಿ ನೀಡುವುದಿಲ್ಲ.",
    };
  }

  if (deferReasons.length > 0) {
    return {
      outcome: "possible_temporary_deferral",
      guidelineVersion: GUIDELINE_VERSION,
      reasons: [...deferReasons, ...reviewReasons],
      nextStepEn:
        "Wait until your temporary reason resolves and consult a blood centre doctor for personalized guidance.",
      nextStepKn:
        "ತಾತ್ಕಾಲಿಕ ಕಾರಣ ಸರಿಯಾಗುವವರೆಗೆ ಕಾಯಿರಿ ಮತ್ತು ವೈಯಕ್ತಿಕ ಸಲಹೆಗಾಗಿ ರಕ್ತ ಕೇಂದ್ರದ ವೈದ್ಯರನ್ನು ಸಂಪರ್ಕಿಸಿ.",
    };
  }

  return {
    outcome: "basic_criteria_satisfied",
    guidelineVersion: GUIDELINE_VERSION,
    reasons: [
      "Based on your answers, no preliminary hold was triggered in this draft pilot guide.",
    ],
    nextStepEn:
      "You may continue to registration and opt in to alerts. Final eligibility, haemoglobin testing, and screening always happen at the hospital or blood bank.",
    nextStepKn:
      "ನೀವು ನೋಂದಣಿ ಮುಂದುವರಿಸಿ ಅಲರ್ಟ್‌ಗಳಿಗೆ ಸಮ್ಮತಿಸಬಹುದು. ಅಂತಿಮ ಅರ್ಹತೆ, ಹಿಮೋಗ್ಲೋಬಿನ್ ಪರೀಕ್ಷೆ ಮತ್ತು ಸ್ಕ್ರೀನಿಂಗ್ ಯಾವಾಗಲೂ ಆಸ್ಪತ್ರೆ ಅಥವಾ ರಕ್ತ ಕೇಂದ್ರದಲ್ಲಿಯೇ ನಡೆಯುತ್ತದೆ.",
  };
}

export const EDUCATION_SLIDES = [
  {
    id: 1,
    durationSec: 7,
    titleEn: "Why Voluntary Donation Matters",
    titleKn: "ಸ್ವಯಂಪ್ರೇರಿತ ರಕ್ತದಾನ ಏಕೆ ಮುಖ್ಯ",
    narrationEn:
      "Safe blood cannot be manufactured. One voluntary unit can support patients facing accidents, surgeries, childbirth complications, or blood disorders.",
    captionKn:
      "ಸುರಕ್ಷಿತ ರಕ್ತವನ್ನು ಕೃತಕವಾಗಿ ತಯಾರಿಸಲಾಗದು. ಒಂದು ಸ್ವಯಂಪ್ರೇರಿತ ಯೂನಿಟ್ ಅಪಘಾತ, ಶಸ್ತ್ರಚಿಕಿತ್ಸೆ, ಹೆರಿಗೆ ತೊಡಕುಗಳು ಅಥವಾ ರಕ್ತ ಕಾಯಿಲೆಗಳಿಂದ ಬಳಲುತ್ತಿರುವ ರೋಗಿಗಳಿಗೆ ನೆರವಾಗುತ್ತದೆ.",
  },
  {
    id: 2,
    durationSec: 7,
    titleEn: "Age, Weight & Collection Volume",
    titleKn: "ವಯಸ್ಸು, ತೂಕ ಮತ್ತು ಸಂಗ್ರಹ ಪ್ರಮಾಣ",
    narrationEn:
      "Healthy adults aged 18 to 65 meeting the minimum weight requirement usually donate 350 or 450 millilitres, confirmed by the blood centre.",
    captionKn:
      "18 ರಿಂದ 65 ವರ್ಷದೊಳಗಿನ ಆರೋಗ್ಯವಂತ ವಯಸ್ಕರು ಕನಿಷ್ಠ ತೂಕ ಪೂರೈಸಿದರೆ ಸಾಮಾನ್ಯವಾಗಿ 350 ಅಥವಾ 450 ಮಿ.ಲೀ ರಕ್ತದಾನ ಮಾಡುತ್ತಾರೆ. ಇದನ್ನು ರಕ್ತ ಕೇಂದ್ರವು ದೃಢಪಡಿಸುತ್ತದೆ.",
  },
  {
    id: 3,
    durationSec: 7,
    titleEn: "Haemoglobin & General Health",
    titleKn: "ಹಿಮೋಗ್ಲೋಬಿನ್ ಮತ್ತು ಸಾಮಾನ್ಯ ಆರೋಗ್ಯ",
    narrationEn:
      "Before collection, staff check haemoglobin levels, blood pressure, temperature, and recent health history to protect both you and the recipient.",
    captionKn:
      "ಸಂಗ್ರಹದ ಮೊದಲು ಸಿಬ್ಬಂದಿ ಹಿಮೋಗ್ಲೋಬಿನ್, ರಕ್ತದೊತ್ತಡ, ತಾಪಮಾನ ಮತ್ತು ಆರೋಗ್ಯ ಇತಿಹಾಸವನ್ನು ಪರಿಶೀಲಿಸಿ ನಿಮ್ಮ ಹಾಗೂ ರೋಗಿಯ ಸುರಕ್ಷತೆಯನ್ನು ಖಚಿತಪಡಿಸುತ್ತಾರೆ.",
  },
  {
    id: 4,
    durationSec: 6,
    titleEn: "Safe Donation Intervals",
    titleKn: "ಸುರಕ್ಷಿತ ರಕ್ತದಾನ ಅಂತರ",
    narrationEn:
      "Allow adequate recovery between donations. Typical pilot guidance uses 90 days after whole blood donation, unless a doctor advises longer.",
    captionKn:
      "ದಾನಗಳ ನಡುವೆ ದೇಹ ಚೇತರಿಸಿಕೊಳ್ಳಲು ಸಾಕಷ್ಟು ಸಮಯ ನೀಡಿ. ವೈದ್ಯರು ಬೇರೆ ಸಲಹೆ ನೀಡದಿದ್ದರೆ ಪೂರ್ಣ ರಕ್ತದಾನದ ನಂತರ ಸಾಮಾನ್ಯವಾಗಿ 90 ದಿನಗಳ ಅಂತರವಿರುತ್ತದೆ.",
  },
  {
    id: 5,
    durationSec: 7,
    titleEn: "Preparing for Your Visit",
    titleKn: "ರಕ್ತದಾನಕ್ಕೆ ಸಿದ್ಧತೆ",
    narrationEn:
      "Eat a light balanced meal, drink plenty of water, rest well, and bring a valid photo ID when you visit the hospital or blood bank.",
    captionKn:
      "ರಕ್ತ ಕೇಂದ್ರಕ್ಕೆ ಭೇಟಿ ನೀಡುವ ಮೊದಲು ಲಘು ಪೌಷ್ಟಿಕ ಊಟ ಮಾಡಿ, ಸಾಕಷ್ಟು ನೀರು ಕುಡಿಯಿರಿ, ವಿಶ್ರಾಂತಿ ಪಡೆಯಿರಿ ಮತ್ತು ಮಾನ್ಯ ಫೋಟೋ ಗುರುತಿನ ಚೀಟಿ ತನ್ನಿರಿ.",
  },
  {
    id: 6,
    durationSec: 6,
    titleEn: "Your Consent & Next Steps",
    titleKn: "ನಿಮ್ಮ ಸಮ್ಮತಿ ಮತ್ತು ಮುಂದಿನ ಹಂತಗಳು",
    narrationEn:
      "Next, complete the short pre-check. On BloodConnect, your contact details are shared only after you accept a specific request and close when it ends.",
    captionKn:
      "ಮುಂದೆ, ಚಿಕ್ಕ ಪೂರ್ವ-ಪರಿಶೀಲನೆಯನ್ನು ಪೂರ್ಣಗೊಳಿಸಿ. BloodConnect ನಲ್ಲಿ ನೀವು ವಿನಂತಿಯನ್ನು ಒಪ್ಪಿಕೊಂಡ ನಂತರವೇ ನಿಮ್ಮ ಸಂಪರ್ಕ ವಿವರಗಳನ್ನು ಹಂಚಿಕೊಳ್ಳಲಾಗುತ್ತದೆ.",
  },
] as const;
