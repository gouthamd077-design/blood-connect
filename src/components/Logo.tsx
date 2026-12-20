import Link from "next/link";

interface LogoProps {
  href?: string;
  size?: "sm" | "md";
}

export function BloodConnectLogo({ href = "/", size = "md" }: LogoProps) {
  const iconSize = size === "sm" ? 26 : 30;
  const content = (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M16 2.5C16 2.5 5.5 13.7 5.5 20.5C5.5 26.299 10.201 30.5 16 30.5C21.799 30.5 26.5 26.299 26.5 20.5C26.5 13.7 16 2.5 16 2.5Z"
          fill="#BE2142"
        />
        <path
          d="M16 14.5V24.5M11 19.5H21"
          stroke="#FFFFFF"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`font-bold tracking-tight ${
          size === "sm" ? "text-[18px]" : "text-[20px]"
        }`}
      >
        <span className="text-[#19283E]">Blood</span>
        <span className="text-[#BE2142]">Connect</span>
      </span>
    </span>
  );

  if (!href) return content;
  return (
    <Link href={href} className="inline-flex items-center rounded-lg py-1">
      {content}
    </Link>
  );
}
