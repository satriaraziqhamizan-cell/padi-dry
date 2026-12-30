export function PadiDryLogo({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="24" cy="14" r="7.5" fill="#F2B417" />
      <path
        d="M24 3v2.5M35 14h-2.5M31.8 6.2L30 8M31.8 21.8L30 20"
        stroke="#F2B417"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M11 33C11 23 16 15 24 11"
        stroke="#2F7D4A"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M11.5 29c-4.5-1.5-6.5-5-5.5-8.5 3.5.5 6.5 3.5 5.5 8.5Z"
        fill="#2F7D4A"
      />
      <path
        d="M13 24c-4.2-2.2-5.5-6-3.8-9.2 3.4 1.2 5.4 4.8 3.8 9.2Z"
        fill="#143D2A"
      />
      <ellipse cx="18" cy="21" rx="2.4" ry="4.2" transform="rotate(32 18 21)" fill="#F2B417" stroke="#143D2A" strokeWidth="1.2" />
      <ellipse cx="22.5" cy="17.5" rx="2.3" ry="3.8" transform="rotate(42 22.5 17.5)" fill="#F2B417" stroke="#143D2A" strokeWidth="1.2" />
      <path
        d="M7 33h26"
        stroke="#143D2A"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
