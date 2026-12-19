import { stackLayers } from "@/data/stack";
import LiteArrival from "./LiteArrival";
import LiteStackLine from "./LiteStackLine";

/**
 * "Do pixel ao banco" na versão leve: as quatro camadas numa linha que se preenche com a
 * rolagem (a requisição que na 3D atravessa as placas) e acende cada camada ao chegar.
 */
export default function LiteStack() {
  return (
    <section id="stack" tabIndex={-1} aria-labelledby="stack-titulo" className="py-[clamp(5rem,14vh,9rem)]">
      <div className="wrap">
        <header className="grid grid-cols-1 items-end gap-6 md:grid-cols-12">
          <h2
            id="stack-titulo" data-lite-title
            className="font-display text-[clamp(3.25rem,11vw,8rem)] uppercase leading-[0.92] md:col-span-8"
          >
            Do pixel ao banco
          </h2>
          <p className="max-w-md text-lg leading-relaxed text-lite-dust md:col-span-4 md:justify-self-end">
            Uma requisição sai da tela, passa pela API e pelo banco e chega pelo deploy. Esta é a stack de cada camada.
          </p>
        </header>

        <div className="relative mt-12 md:mt-16">
          <LiteStackLine />

          <ol>
            {stackLayers.map((layer) => (
              <li
                key={layer.label}
                className="relative grid grid-cols-1 gap-4 pb-14 pl-10 last:pb-0 sm:pl-14 lg:grid-cols-12 lg:gap-6 lg:pb-20"
              >
                <span
                  aria-hidden="true"
                  data-layer-dot
                  className="group/dot absolute left-[2px] top-3 h-[11px] w-[11px] rounded-full border border-lite-amber bg-lite-night"
                >
                  <span className="absolute inset-[-1px] rounded-full bg-lite-amber opacity-0 shadow-[0_0_14px_3px_rgb(245_166_35/0.45)] transition-opacity duration-500 group-data-[on=on]/dot:opacity-100" />
                </span>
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
