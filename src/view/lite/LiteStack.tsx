import { stackLayers } from "@/data/stack";
import LiteArrival from "./LiteArrival";

/**
 * "Do pixel ao banco" na versão leve: as quatro camadas numa linha, com um ponto de luz
 * descendo por ela (a requisição que na 3D atravessa as placas). Só CSS.
 */
export default function LiteStack() {
  return (
    <section id="stack" tabIndex={-1} aria-labelledby="stack-titulo" className="py-[clamp(5rem,14vh,9rem)]">
      <div className="wrap">
        <header className="grid grid-cols-1 items-end gap-6 md:grid-cols-12">
          <h2
            id="stack-titulo"
            className="font-display text-[clamp(3.25rem,11vw,8rem)] uppercase leading-[0.92] md:col-span-8"
          >
            Do pixel ao banco
          </h2>
          <p className="max-w-md text-lg leading-relaxed text-lite-dust md:col-span-4 md:justify-self-end">
            Uma requisição sai da tela, passa pela API e pelo banco e chega pelo deploy. Esta é a stack de cada camada.
          </p>
        </header>

        <div className="relative mt-12 md:mt-16">
          <span aria-hidden="true" className="absolute bottom-3 left-[7px] top-3 w-px bg-lite-seam">
            <span className="lite-travel absolute inset-0">
              <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lite-amber shadow-[0_0_16px_4px_rgb(245_166_35/0.5)]" />
            </span>
          </span>

          <ol>
            {stackLayers.map((layer) => (
              <li
                key={layer.label}
                className="relative grid grid-cols-1 gap-4 pb-14 pl-10 last:pb-0 sm:pl-14 lg:grid-cols-12 lg:gap-6 lg:pb-20"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-[2px] top-3 h-[11px] w-[11px] rounded-full border border-lite-amber bg-lite-night"
                />
                <h3 className="font-display text-[clamp(2.5rem,6vw,4.5rem)] uppercase leading-none lg:col-span-4">
                  {layer.label}
                </h3>
                <div className="lg:col-span-8">
                  <p className="text-xl font-semibold leading-snug">{layer.title}</p>
                  <p className="mt-3 max-w-2xl leading-relaxed text-lite-dust">{layer.text}</p>
                  <ul className="mt-5 flex flex-wrap gap-2" aria-label={`Tecnologias de ${layer.label}`}>
                    {layer.stack.map((item) => (
                      <li
                        key={item}
                        className="rounded-full border border-lite-seam bg-lite-night-2 px-3 py-1 font-mono text-xs text-lite-sand/85"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                  {layer.arrival ? <LiteArrival /> : null}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
