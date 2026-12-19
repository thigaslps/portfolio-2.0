import { profile } from "@/data/profile";

/** Sobre na versão leve: o primeiro parágrafo em destaque, o resto e a base embaixo. */
export default function LiteAbout() {
  const [lead, ...rest] = profile.about;

  return (
    <section
      id="sobre"
      tabIndex={-1}
      aria-labelledby="sobre-titulo"
      className="border-t border-lite-seam py-[clamp(5rem,14vh,9rem)]"
    >
      <div className="wrap">
        <h2 id="sobre-titulo" data-lite-title className="font-display text-[clamp(3.25rem,10vw,7rem)] uppercase leading-[0.86]">
          Sobre mim
        </h2>
        <p className="mt-8 max-w-5xl text-[clamp(1.4rem,2.8vw,2.4rem)] font-medium leading-[1.3] tracking-[-0.01em]">
          {lead}
        </p>
        <div className="mt-12 grid grid-cols-1 gap-8 border-t border-lite-seam pt-8 md:grid-cols-12 md:gap-6">
          <div className="flex flex-col gap-5 text-lg leading-relaxed text-lite-dust md:col-span-7">
            {rest.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          <dl className="md:col-span-4 md:col-start-9">
            <dt className="text-sm text-lite-dust">Base</dt>
            <dd className="mt-1.5 text-lg text-lite-sand">{profile.base}</dd>
          </dl>
        </div>
      </div>
    </section>
  );
}
