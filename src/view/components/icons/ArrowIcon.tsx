type ArrowIconProps = {
  direction?: "up-right" | "up" | "down" | "right";
  className?: string;
};

const rotation = { "up-right": 0, up: -45, right: 45, down: 135 } as const;

/** Seta fina usada em links externos e botões. */
export default function ArrowIcon({ direction = "up-right", className = "h-3.5 w-3.5" }: ArrowIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={{ rotate: `${rotation[direction]}deg` }}
    >
      <path d="M4.5 11.5 11.5 4.5M5.5 4.5h6v6" />
    </svg>
  );
}
