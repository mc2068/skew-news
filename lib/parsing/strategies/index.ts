import { apStrategy } from "@/lib/parsing/strategies/ap"
import { bbcStrategy } from "@/lib/parsing/strategies/bbc"
import { foxStrategy } from "@/lib/parsing/strategies/fox"
import { genericStrategy } from "@/lib/parsing/strategies/generic"
import { guardianStrategy } from "@/lib/parsing/strategies/guardian"
import { nprStrategy } from "@/lib/parsing/strategies/npr"
import { reutersStrategy } from "@/lib/parsing/strategies/reuters"
import type { ParserStrategy } from "@/lib/parsing/strategies/types"

const STRATEGIES: Record<string, ParserStrategy> = {
  ap: apStrategy,
  bbc: bbcStrategy,
  fox: foxStrategy,
  guardian: guardianStrategy,
  npr: nprStrategy,
  reuters: reutersStrategy,
}

/** Strategy for `sources.parser_strategy`; null or unknown names fall back to generic. */
export function getParserStrategy(name: string | null): ParserStrategy {
  return (name && STRATEGIES[name.trim().toLowerCase()]) || genericStrategy
}

export type { ParserStrategy } from "@/lib/parsing/strategies/types"
