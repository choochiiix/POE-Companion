/** Keep the original text and the signs, decimal places and units on each amount. */
export function EffectText({ text }: { text: string }) {
  return <>{text.split(/([+−-]?\d+(?:\.\d+)?(?:–\d+(?:\.\d+)?)?%?)/g).map((part, i) =>
    i % 2 ? <strong key={i}>{part}</strong> : part)}</>;
}

export function EffectRows({ lines }: { lines: string[] }) {
  return <ul className="gem-effect-rows">
    {lines.map(line => <li key={line}><EffectText text={line}/></li>)}
  </ul>;
}
