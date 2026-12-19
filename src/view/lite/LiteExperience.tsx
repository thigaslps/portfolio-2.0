import { experiences } from "@/data/experience";

/** Experiência na versão leve: a linha do tempo, da mais recente para a mais antiga. */
export default function LiteExperience() {
  return (
    <section
      id="experiencia"
      tabIndex={-1}
      aria-labelledby="experiencia-titulo"
      className="border-t border-lite-seam py-[clamp(5rem,14vh,9rem)]"
    >
      <div className="wrap">
        <header className="grid grid-cols-1 items-end gap-6 md:grid-cols-12">
          <h2
            id="experiencia-titulo" data-lite-title
            className="font-display text-[clamp(3.25rem,10vw,8rem)] uppercase leading-[0.92] md:col-span-7"
          >
            Experiência
          </h2>
          <p className="max-w-md text-lg leading-relaxed text-lite-dust md:col-span-5 md:justify-self-end">
            Desde 2024 entre produto, software house e SEO técnico.
          </p>
        </header>

        <ol className="mt-12 md:mt-16">
          {experiences.map((job) => (
            <li
              key={job.company}
              className="grid grid-cols-1 gap-2 border-t border-lite-seam py-8 sm:grid-cols-[13rem_1fr] sm:gap-6 lg:grid-cols-12"
            >
              <p className="font-mono text-sm text-lite-dust sm:pt-2 lg:col-span-3">{job.period}</p>
              <h3 className="font-display text-[clamp(2.25rem,4.5vw,3.5rem)] uppercase leading-none lg:col-span-4">
                {job.company}
              </h3>
              <div className="sm:col-start-2 lg:col-span-5 lg:col-start-8">
                <p className="font-medium text-lite-amber">{job.role}</p>
                <p className="mt-2 leading-relaxed text-lite-sand/80">{job.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
