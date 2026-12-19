"use client";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCube } from "@fortawesome/free-solid-svg-icons";
import { profile } from "@/data/profile";
import ArrowIcon from "@/view/components/icons/ArrowIcon";
import VersionSwitch from "@/view/components/version/VersionSwitch";

export default function LiteFooter() {
  return (
    <footer className="py-8">
      <div className="wrap flex flex-col gap-3 text-sm text-lite-dust lg:flex-row lg:items-center lg:justify-between">
        <p>
          © {new Date().getFullYear()} {profile.name}. Versão leve, sem 3D.
        </p>
        <VersionSwitch
          to="3d"
          className="link-draw inline-flex min-h-11 items-center gap-2 self-start text-lite-sand lg:self-auto"
        >
          <FontAwesomeIcon icon={faCube} className="h-3.5 w-3.5 text-lite-amber" />
          Ver a versão 3D
        </VersionSwitch>
        <a
          href="#inicio"
          className="link-draw inline-flex min-h-11 items-center gap-2 self-start whitespace-nowrap text-lite-sand lg:self-auto"
        >
          Voltar ao topo
          <ArrowIcon direction="up" className="h-3 w-3" />
        </a>
      </div>
    </footer>
  );
}
