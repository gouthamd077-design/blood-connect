export type AppLanguage = "en" | "kn" | "hi";

export interface TranslationSet {
  greetingMorning: string;
  greetingAfternoon: string;
  greetingEvening: string;
  greetingSub: string;
  guestWelcome: string;
  heroTitle: string;
  heroDesc: string;
  requestBlood: string;
  donateBlood: string;
  bloodBanks: string;
  donationCamps: string;
  myRequests: string;
  notifications: string;
  profile: string;
  explore: string;
  home: string;
}

export const TRANSLATIONS: Record<AppLanguage, TranslationSet> = {
  en: {
    greetingMorning: "Good Morning",
    greetingAfternoon: "Good Afternoon",
    greetingEvening: "Good Evening",
    greetingSub: "Every drop can make a difference.",
    guestWelcome: "Welcome to BloodConnect",
    heroTitle: "Find Blood. Connect Donors. Save Lives.",
    heroDesc:
      "Search nearby blood banks, connect with available donors and track hospital-verified blood requests from one platform.",
    requestBlood: "Request Blood",
    donateBlood: "Donate Blood",
    bloodBanks: "Blood Banks",
    donationCamps: "Donation Camps",
    myRequests: "My Requests",
    notifications: "Notifications",
    profile: "Profile",
    explore: "Explore",
    home: "Home",
  },
  kn: {
    greetingMorning: "ಶುಭೋದಯ",
    greetingAfternoon: "ಶುಭ ಮಧ್ಯಾಹ್ನ",
    greetingEvening: "ಶುಭ ಸಂಜೆ",
    greetingSub: "ಪ್ರತಿ ಹನಿ ಜೀವವನ್ನು ಉಳಿಸಬಹುದು.",
    guestWelcome: "ಬ್ಲಡ್‌ಕನೆಕ್ಟ್‌ಗೆ ಸ್ವಾಗತ",
    heroTitle: "ರಕ್ತ ಹುಡುಕಿ. ದಾನಿಗಳನ್ನು ಸಂಪರ್ಕಿಸಿ. ಜೀವ ಉಳಿಸಿ.",
    heroDesc:
      "ಹತ್ತಿರದ ರಕ್ತನಿಧಿಗಳನ್ನು ಹುಡುಕಿ, ಲಭ್ಯ ದಾನಿಗಳೊಂದಿಗೆ ಸಂಪರ್ಕ ಸಾಧಿಸಿ ಮತ್ತು ಆಸ್ಪತ್ರೆ ದೃಢೀಕರಿಸಿದ ವಿನಂತಿಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.",
    requestBlood: "ರಕ್ತ ವಿನಂತಿಸಿ",
    donateBlood: "ರಕ್ತದಾನ ಮಾಡಿ",
    bloodBanks: "ರಕ್ತನಿಧಿಗಳು",
    donationCamps: "ರಕ್ತದಾನ ಶಿಬಿರಗಳು",
    myRequests: "ನನ್ನ ವಿನಂತಿಗಳು",
    notifications: "ಸೂಚನೆಗಳು",
    profile: "ಪ್ರೊಫೈಲ್",
    explore: "ಅನ್ವೇಷಿಸಿ",
    home: "ಮುಖಪುಟ",
  },
  hi: {
    greetingMorning: "सुप्रभात",
    greetingAfternoon: "शुभ दोपहर",
    greetingEvening: "शुभ संध्या",
    greetingSub: "हर बूँद किसी की जान बचा सकती है।",
    guestWelcome: "BloodConnect में आपका स्वागत है",
    heroTitle: "रक्त खोजें। दाताओं से जुड़ें। जीवन बचाएं।",
    heroDesc:
      "नजदीकी ब्लड बैंक खोजें, उपलब्ध दाताओं से जुड़ें और अस्पताल-सत्यापित अनुरोधों को एक ही प्लेटफॉर्म पर ट्रैक करें।",
    requestBlood: "रक्त अनुरोध करें",
    donateBlood: "रक्तदान करें",
    bloodBanks: "ब्लड बैंक",
    donationCamps: "रक्तदान शिविर",
    myRequests: "मेरे अनुरोध",
    notifications: "सूचनाएँ",
    profile: "प्रोफ़ाइल",
    explore: "खोजें",
    home: "होम",
  },
};

export function getGreetingByHour(lang: AppLanguage = "en"): string {
  const hour = new Date().getHours();
  const t = TRANSLATIONS[lang] ?? TRANSLATIONS.en;
  if (hour < 12) return t.greetingMorning;
  if (hour < 17) return t.greetingAfternoon;
  return t.greetingEvening;
}
