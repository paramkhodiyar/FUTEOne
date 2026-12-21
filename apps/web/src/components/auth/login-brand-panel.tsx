export function LoginBrandPanel() {
  return (
    <section
      aria-label="Futé Services visual panel"
      className="relative hidden overflow-hidden bg-[#222822] lg:flex lg:flex-col lg:justify-between lg:p-12"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 22% 24%, rgba(135, 148, 124, 0.22), transparent 52%), radial-gradient(circle at 82% 72%, rgba(197, 143, 114, 0.16), transparent 48%), linear-gradient(155deg, #272d26 0%, #1d221d 100%)",
        }}
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #edeae3 1px, transparent 1px), linear-gradient(to bottom, #edeae3 1px, transparent 1px)",
          backgroundSize: "52px 52px",
        }}
      />

      <div className="relative z-10 flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#87947c] text-sm font-semibold text-[#1d221d]"
        >
          F
        </span>
        <span className="text-sm font-semibold tracking-wide text-[#f6f4ef]">FuteOne</span>
      </div>

      <div aria-hidden="true" className="relative z-10 my-auto flex items-center justify-center">
        <svg
          viewBox="0 0 560 440"
          className="h-auto w-full max-w-[540px]"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <g className="animate-futeone-orbit" opacity="0.28">
            <circle
              cx="280"
              cy="220"
              r="186"
              stroke="#edeae3"
              strokeWidth="1"
              strokeDasharray="6 10"
            />
            <circle cx="280" cy="34" r="4" fill="#c58f72" />
          </g>

          <g className="animate-futeone-orbit-reverse" opacity="0.24">
            <circle
              cx="280"
              cy="220"
              r="136"
              stroke="#a7b49b"
              strokeWidth="1"
              strokeDasharray="3 8"
            />
            <circle cx="416" cy="220" r="3.5" fill="#a7b49b" />
          </g>

          <g className="animate-futeone-float-slow">
            <rect
              x="76"
              y="108"
              width="178"
              height="214"
              rx="14"
              fill="#2f362e"
              fillOpacity="0.88"
              stroke="#87947c"
              strokeOpacity="0.45"
              strokeWidth="1.2"
            />
            <rect x="98" y="134" width="54" height="8" rx="4" fill="#87947c" fillOpacity="0.65" />
            <rect x="98" y="158" width="128" height="6" rx="3" fill="#edeae3" fillOpacity="0.22" />
            <rect x="98" y="176" width="104" height="6" rx="3" fill="#edeae3" fillOpacity="0.16" />
            <rect x="98" y="200" width="134" height="22" rx="6" fill="#c58f72" fillOpacity="0.2" />
            <rect x="108" y="208" width="76" height="6" rx="3" fill="#c58f72" fillOpacity="0.85" />
            <rect x="98" y="236" width="122" height="6" rx="3" fill="#edeae3" fillOpacity="0.16" />
            <rect x="98" y="254" width="88" height="6" rx="3" fill="#edeae3" fillOpacity="0.14" />
            <rect x="98" y="280" width="134" height="20" rx="6" fill="#c58f72" fillOpacity="0.15" />
            <rect x="108" y="287" width="92" height="6" rx="3" fill="#c58f72" fillOpacity="0.68" />
          </g>

          <path
            d="M254 211 C 292 211, 276 178, 306 178"
            stroke="#c58f72"
            strokeWidth="2"
            strokeLinecap="round"
            className="animate-futeone-trace"
          />
          <path
            d="M254 290 C 292 290, 278 262, 306 262"
            stroke="#a7b49b"
            strokeWidth="2"
            strokeLinecap="round"
            className="animate-futeone-trace"
          />

          <g className="animate-futeone-float-alt">
            <rect
              x="306"
              y="124"
              width="178"
              height="214"
              rx="14"
              fill="#f6f4ef"
              fillOpacity="0.09"
              stroke="#edeae3"
              strokeOpacity="0.32"
              strokeWidth="1.2"
            />
            <rect x="328" y="150" width="66" height="8" rx="4" fill="#c58f72" fillOpacity="0.82" />
            <rect
              x="328"
              y="170"
              width="134"
              height="24"
              rx="6"
              fill="#87947c"
              fillOpacity="0.28"
            />
            <rect x="338" y="179" width="84" height="6" rx="3" fill="#d8e0d0" fillOpacity="0.92" />
            <rect x="328" y="208" width="114" height="6" rx="3" fill="#edeae3" fillOpacity="0.22" />
            <rect x="328" y="226" width="96" height="6" rx="3" fill="#edeae3" fillOpacity="0.16" />
            <rect
              x="328"
              y="250"
              width="134"
              height="24"
              rx="6"
              fill="#87947c"
              fillOpacity="0.25"
            />
            <rect x="338" y="259" width="98" height="6" rx="3" fill="#d8e0d0" fillOpacity="0.88" />
            <rect
              x="328"
              y="294"
              width="68"
              height="20"
              rx="10"
              fill="#87947c"
              fillOpacity="0.82"
            />
            <rect x="342" y="301" width="40" height="6" rx="3" fill="#1d221d" fillOpacity="0.85" />
          </g>

          <g className="animate-futeone-float-slow">
            <rect
              x="212"
              y="54"
              width="136"
              height="42"
              rx="21"
              fill="#2a3129"
              stroke="#c58f72"
              strokeOpacity="0.55"
              strokeWidth="1.2"
            />
            <circle cx="236" cy="75" r="5" fill="#87947c" className="animate-futeone-pulse-soft" />
            <rect x="252" y="72" width="76" height="6" rx="3" fill="#edeae3" fillOpacity="0.72" />
          </g>

          <circle
            cx="280"
            cy="376"
            r="14"
            stroke="#87947c"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          <circle cx="280" cy="376" r="4.5" fill="#c58f72" className="animate-futeone-pulse-soft" />
          <line x1="210" y1="376" x2="260" y2="376" stroke="#edeae3" strokeOpacity="0.2" />
          <line x1="300" y1="376" x2="350" y2="376" stroke="#edeae3" strokeOpacity="0.2" />
        </svg>
      </div>

      <div className="relative z-10 max-w-md space-y-2.5">
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#a7b49b]">
          Document Change Intelligence
        </p>
        <h1 className="text-4xl font-semibold tracking-tight text-[#f6f4ef]">Futé Services</h1>
        <p className="text-sm leading-relaxed text-[#dedad1]/80">
          Every project brief revision traced with verifiable evidence, tenant isolation, and human
          approval.
        </p>
      </div>
    </section>
  );
}
