import { z } from "zod"

import { LOADED_TERMS_MAX, LOADED_TERM_MAX_CHARS } from "@/lib/ai/limits"

type Percentages = { leftPercentage: number; centerPercentage: number; rightPercentage: number }

function percentageFor(output: Percentages, label: "left" | "center" | "right"): number {
  if (label === "left") return output.leftPercentage
  if (label === "center") return output.centerPercentage
  return output.rightPercentage
}

const percentage = (side: string) =>
  z
    .number()
    .int()
    .min(0)
    .max(100)
    .describe(`Share of the article's framing that leans ${side}, 0 to 100.`)

/**
 * Model-facing analysis schema (AGENTS.md section 19). Plain objects, enums and arrays only:
 * the Gemini response schema does not support unions. The refinements run during the SDK's
 * validation, so a violation counts as invalid output and triggers the retry.
 */
export const articleAnalysisSchema = z
  .object({
    summary: z
      .string()
      .min(1)
      .describe("Neutral 2-4 sentence summary of what the article reports, without opinion."),
    sentimentScore: z
      .number()
      .min(-1)
      .max(1)
      .describe("Overall tone of the article from -1 (very negative) to 1 (very positive)."),
    sentimentLabel: z
      .enum(["positive", "neutral", "negative"])
      .describe("Sentiment label consistent with sentimentScore."),
    politicalFramingLabel: z
      .enum(["left", "center", "right", "mixed", "unclear"])
      .describe(
        "AI-estimated political framing. Match the highest percentage; use mixed when percentages are close, unclear when evidence is weak.",
      ),
    leftPercentage: percentage("left"),
    centerPercentage: percentage("center"),
    rightPercentage: percentage("right"),
    confidence: z
      .number()
      .min(0)
      .max(1)
      .describe("Confidence in the framing estimate from 0 to 1. Keep it low when evidence is weak."),
    framingNotes: z
      .string()
      .min(1)
      .describe("2-5 sentences citing wording, emphasis, sourcing or omissions in the text that support the estimate."),
    loadedTerms: z
      .array(z.string().min(1).max(LOADED_TERM_MAX_CHARS))
      .max(LOADED_TERMS_MAX)
      .describe("Emotionally or politically loaded words or short phrases quoted exactly from the article. May be empty."),
  })
  .refine(
    (output) => output.leftPercentage + output.centerPercentage + output.rightPercentage === 100,
    { message: "leftPercentage + centerPercentage + rightPercentage must equal 100" },
  )
  .refine(
    (output) => {
      const label = output.politicalFramingLabel
      if (label === "mixed" || label === "unclear") return true
      const highest = Math.max(output.leftPercentage, output.centerPercentage, output.rightPercentage)
      return percentageFor(output, label) === highest
    },
    { message: "A left, center or right label must match the highest percentage" },
  )

export type ArticleAnalysisOutput = z.infer<typeof articleAnalysisSchema>
