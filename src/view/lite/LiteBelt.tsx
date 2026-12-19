/** O que corre na faixa: a base de cada camada da stack. */
const WORDS = ["TypeScript", "Next.js", "React", "NestJS", "Java", "MySQL", "PostgreSQL", "Docker"];

/**
 * Faixa que corre entre o hero e os projetos, como a do portfólio antigo. A animação é só de
 * CSS (transform no compositor). Enfeite: o leitor de tela pula, a stack está na seção dela.
 */
export default function LiteBelt() {
  return (
    <div aria-hidden="true" className="overflow-hidden border-y border-lite-seam bg-lite-night-2 py-6 sm:py-8">
      <div className="lite-belt flex w-max">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 items-center">
            {WORDS.map((word, index) => (
              <span key={word} className="flex items-center">
                <span
                  className={`font-display text-[clamp(2.75rem,7vw,5.5rem)] uppercase leading-none ${
                    index % 2 === 1 ? "lite-outline" : "text-lite-sand"
                  }`}
                >
                  {word}
                </span>
                <span className="mx-[clamp(1.25rem,3vw,2.5rem)] h-2.5 w-2.5 rotate-45 bg-lite-amber" />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
