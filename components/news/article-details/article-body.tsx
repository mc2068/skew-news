type ArticleBodyProps = {
  rawText: string
}

/** Splits on blank lines, or on single line breaks when the text has no blank lines. */
function toParagraphs(text: string): string[] {
  const separator = /\n\s*\n/.test(text) ? /\n\s*\n/ : /\n/
  return text
    .split(separator)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
}

function ArticleBody({ rawText }: ArticleBodyProps) {
  return (
    <div className="mt-8 space-y-5 type-body-lg text-text-primary">
      {toParagraphs(rawText).map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </div>
  )
}

export { ArticleBody, toParagraphs }
export type { ArticleBodyProps }
