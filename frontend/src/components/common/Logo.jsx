import { Link } from "react-router-dom";

function Logo({ showText = true }) {
  return (
    <Link
      to="/"
      aria-label="Krikbuzz Live Home"
      className="group inline-flex items-center gap-2 select-none"
    >
      {/* Custom K logo */}
      <svg
        width="46"
        height="46"
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
        className="h-10 w-10 shrink-0 transition-transform duration-300 group-hover:scale-110 sm:h-12 sm:w-12"
      >
        <defs>
          <linearGradient
            id="logoGradient"
            x1="0"
            y1="0"
            x2="1"
            y2="1"
          >
            <stop offset="0%" stopColor="var(--primary)" />
            <stop offset="100%" stopColor="var(--primary-hover)" />
          </linearGradient>
        </defs>

        {/* Left stroke */}
        <path
          d="M12 5H22L12 43H2L12 5Z"
          fill="url(#logoGradient)"
        />

        {/* Upper stroke */}
        <path
          d="M34 5H47L21 27H9L34 5Z"
          fill="var(--primary)"
        />

        {/* Lower stroke */}
        <path
          d="M25 20L40 43H27L16 27L25 20Z"
          fill="url(#logoGradient)"
        />

        {/* Speed detail */}
        <path
          d="M5 7H9L4 24H0L5 7Z"
          fill="var(--primary)"
          opacity="0.45"
        />
      </svg>

      {/* Brand name */}
      {showText && (
        <div className="flex items-baseline gap-1">
          <span className="text-xl font-black italic tracking-tighter text-main sm:text-2xl lg:text-3xl">
            Krikbuzz
          </span>

          <span className="text-lg font-extrabold italic tracking-tight text-brand sm:text-xl lg:text-2xl">
            Live
          </span>
        </div>
      )}
    </Link>
  );
}

export default Logo;