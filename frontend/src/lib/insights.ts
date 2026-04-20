export type Mood = "Low" | "Neutral" | "Good";

export type InsightSnapshot = {
  moodScore: number;
  riskScore: number;
  triggerMask: number;
  crisis: boolean;
  createdAt: number;
};

const CRISIS_PHRASES = [
  "can't handle",
  "cant handle",
  "end it",
  "kill myself",
  "suicide",
  "no reason to live",
];

const NEGATIVE_WORDS = ["alone", "stressed", "hopeless", "tired", "anxious", "panic"];
const POSITIVE_WORDS = ["better", "okay", "improving", "calm", "grateful", "hope"];
const TRIGGERS = ["sleep", "school", "work", "money", "family"] as const;

function clampScore(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function moodLabelFromScore(score: number): Mood {
  if (score <= 35) return "Low";
  if (score >= 65) return "Good";
  return "Neutral";
}

export function riskLabelFromScore(score: number) {
  if (score >= 75) return "High";
  if (score >= 45) return "Guarded";
  return "Low";
}

export function decodeTriggerMask(mask: number) {
  return TRIGGERS.filter((_, index) => (mask & (1 << index)) !== 0);
}

export function analyzeMessages(messages: string[]): InsightSnapshot {
  const text = messages.join(" \n").toLowerCase();

  const crisis = CRISIS_PHRASES.some((p) => text.includes(p));

  let signal = 0;
  for (const w of NEGATIVE_WORDS) if (text.includes(w)) signal -= 12;
  for (const w of POSITIVE_WORDS) if (text.includes(w)) signal += 10;

  const moodScore = clampScore(50 + signal);

  let riskScore = 20;
  for (const w of NEGATIVE_WORDS) if (text.includes(w)) riskScore += 10;
  if (text.includes("panic")) riskScore += 10;
  if (text.includes("hopeless")) riskScore += 15;
  if (crisis) riskScore = 100;

  const triggerMask = TRIGGERS.reduce((mask, trigger, index) => {
    return text.includes(trigger) ? mask | (1 << index) : mask;
  }, 0);

  return {
    moodScore,
    riskScore: clampScore(riskScore),
    triggerMask,
    crisis,
    createdAt: Date.now(),
  };
}

